/**
 * EditAccel — Periods Export
 * Builds spec.json and prompt.md from a scan result + presets + transcript.
 *
 * Pure Node, no CEP dependencies. Caller (periods-tab.js) supplies all input.
 */
'use strict';

var fs = require('fs');
var path = require('path');

/**
 * Build the engine-agnostic spec object from a scan result.
 *
 * scan: result of getPeriodsAndEvents() — { sequence, periods, orphanEvents, overlaps }
 * presets: array of { name, prompt } from settings
 * transcriptByPeriodKey: optional { [key]: string } — transcript rebased to period start
 * channel: string (from style contract)
 */
function buildSpec(scan, presets, transcriptByPeriodKey, channel) {
    var presetMap = {};
    (presets || []).forEach(function (p) { presetMap[p.name] = p; });
    transcriptByPeriodKey = transcriptByPeriodKey || {};

    var spec = {
        version: 1,
        generatedAt: new Date().toISOString(),
        channel: channel || '',
        sequence: scan.sequence,
        periods: scan.periods.map(function (p) {
            return {
                key: p.key,
                title: p.title,
                preset: p.preset || null,
                presetDescription: p.preset && presetMap[p.preset] ?
                    presetMap[p.preset].prompt : null,
                notes: p.notes || '',
                startSeconds: round3(p.startSeconds),
                durationSeconds: round3(p.durationSeconds),
                startTicks: p.startTicks,
                endTicks: p.endTicks,
                transcript: transcriptByPeriodKey[p.key] || '',
                events: p.events.map(function (e) {
                    return {
                        timeRelativeSeconds: round3(e.timeRelativeSeconds),
                        label: e.label || '',
                        payload: e.payload || ''
                    };
                })
            };
        }),
        diagnostics: {
            orphanEvents: scan.orphanEvents || [],
            overlaps: scan.overlaps || [],
            periodsMissingPreset: scan.periods
                .filter(function (p) { return !p.preset; })
                .map(function (p) { return p.key; })
        }
    };

    return spec;
}

function round3(n) {
    if (typeof n !== 'number' || isNaN(n)) return 0;
    return Math.round(n * 1000) / 1000;
}

/**
 * Render prompt.md from a template by replacing {{placeholders}}.
 *
 * Supported placeholders (top-level):
 *   {{channel}}
 *   {{generated_at}}
 *   {{sequence_name}} {{sequence_fps}} {{sequence_width}} {{sequence_height}}
 *   {{style_contract_path}}
 *   {{run_folder}}
 *   {{periods_block}}     — auto-rendered repeated section
 *
 * The per-period sub-template is delimited by {{#each period}}…{{/each}}
 * with placeholders:
 *   {{key}} {{title}} {{preset}} {{preset_description}} {{notes}}
 *   {{duration_seconds}} {{fps}} {{transcript}}
 *   {{events_table}}
 *   {{output_composition}}
 *   {{output_mp4}}
 */
function renderPrompt(template, spec, styleContractPath, runFolder) {
    var eachRe = /\{\{#each period\}\}([\s\S]*?)\{\{\/each\}\}/;
    var match = eachRe.exec(template);
    var perPeriodTpl = match ? match[1] : '';

    var periodsRendered = spec.periods.map(function (p) {
        var ctx = {
            key: p.key,
            title: p.title,
            preset: p.preset || '(none)',
            preset_description: p.presetDescription || '',
            notes: p.notes || '',
            duration_seconds: String(p.durationSeconds),
            fps: String(spec.sequence.fps),
            transcript: p.transcript || '(no transcript available)',
            events_table: renderEventsTable(p.events),
            output_composition: p.key,
            output_mp4: path.posix.join('out', p.key + '.mp4')
        };
        return interpolate(perPeriodTpl, ctx);
    }).join('\n\n');

    var topCtx = {
        channel: spec.channel || '',
        generated_at: spec.generatedAt,
        sequence_name: spec.sequence.name,
        sequence_fps: String(spec.sequence.fps),
        sequence_width: String(spec.sequence.width),
        sequence_height: String(spec.sequence.height),
        style_contract_path: styleContractPath || '',
        run_folder: runFolder || '',
        periods_block: periodsRendered
    };

    var top = match ? template.replace(eachRe, '{{periods_block}}') : template;
    return interpolate(top, topCtx);
}

function interpolate(tpl, ctx) {
    return tpl.replace(/\{\{(\w+)\}\}/g, function (m, key) {
        return ctx.hasOwnProperty(key) ? ctx[key] : m;
    });
}

function renderEventsTable(events) {
    if (!events || events.length === 0) return '_(no events)_';
    var lines = [
        '| Time (s) | Label | Payload |',
        '|---:|---|---|'
    ];
    events.forEach(function (e) {
        lines.push('| ' + e.timeRelativeSeconds.toFixed(2) +
            ' | ' + escapePipes(e.label) +
            ' | ' + escapePipes(e.payload) + ' |');
    });
    return lines.join('\n');
}

function escapePipes(s) {
    return String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

/**
 * Write spec.json + prompt.md to a run folder. Creates the folder if needed.
 * Returns { runFolder, specPath, promptPath }.
 */
function writeRun(projectDir, scan, presets, transcriptByPeriodKey, channel,
                  promptTemplate, styleContractPath) {
    var ts = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    var runFolder = path.join(projectDir, '.editaccel', 'runs', ts);
    fs.mkdirSync(runFolder, { recursive: true });
    fs.mkdirSync(path.join(runFolder, 'out'), { recursive: true });

    var spec = buildSpec(scan, presets, transcriptByPeriodKey, channel);
    var specPath = path.join(runFolder, 'spec.json');
    var promptPath = path.join(runFolder, 'prompt.md');

    fs.writeFileSync(specPath, JSON.stringify(spec, null, 2), 'utf8');

    var prompt = renderPrompt(promptTemplate, spec, styleContractPath, runFolder);
    fs.writeFileSync(promptPath, prompt, 'utf8');

    return { runFolder: runFolder, specPath: specPath, promptPath: promptPath, spec: spec };
}

/**
 * Slice a transcript (array of {startSeconds, endSeconds, text}) into
 * per-period strings, rebased so each period starts at 0.
 */
function sliceTranscriptByPeriods(captionEntries, periods) {
    var out = {};
    if (!captionEntries || captionEntries.length === 0) return out;

    periods.forEach(function (p) {
        var pStart = p.startSeconds;
        var pEnd = p.startSeconds + p.durationSeconds;
        var lines = [];
        captionEntries.forEach(function (c) {
            if (c.endSeconds <= pStart || c.startSeconds >= pEnd) return;
            var rel = Math.max(0, c.startSeconds - pStart);
            lines.push('[' + rel.toFixed(1) + 's] ' + (c.text || '').replace(/\s+/g, ' ').trim());
        });
        out[p.key] = lines.join('\n');
    });
    return out;
}

/**
 * Parse an SRT (SubRip) subtitle file into [{startSeconds, endSeconds, text}].
 * Handles \r\n line endings and both ',' and '.' millisecond separators.
 */
function parseSrt(srtText) {
    if (!srtText) return [];
    var entries = [];
    var blocks = String(srtText).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split(/\n\n+/);
    var timingRe = /(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/;
    blocks.forEach(function (block) {
        var lines = block.split('\n').filter(function (l) { return l.length > 0; });
        if (lines.length < 2) return;
        var timingIdx = -1;
        for (var i = 0; i < lines.length; i++) {
            if (timingRe.test(lines[i])) { timingIdx = i; break; }
        }
        if (timingIdx < 0) return;
        var m = timingRe.exec(lines[timingIdx]);
        var startSec = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
        var endSec = (+m[5]) * 3600 + (+m[6]) * 60 + (+m[7]) + (+m[8]) / 1000;
        var text = lines.slice(timingIdx + 1).join(' ').trim();
        // Strip simple HTML tags Premiere sometimes adds
        text = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        if (text) entries.push({ startSeconds: startSec, endSeconds: endSec, text: text });
    });
    return entries;
}

module.exports = {
    buildSpec: buildSpec,
    renderPrompt: renderPrompt,
    writeRun: writeRun,
    sliceTranscriptByPeriods: sliceTranscriptByPeriods,
    parseSrt: parseSrt
};
