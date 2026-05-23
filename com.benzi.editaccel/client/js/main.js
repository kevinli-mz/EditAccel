/**
 * EditAccel — Main Controller
 * Tab switching, settings panel, error modal, welcome flow, and initialization.
 */
/* globals EditAccelBridge, EditAccelSettings, MOGRTTab, VideoTab, ImageTab, RecommendTab, PeriodsTab */
'use strict';

(function () {
    // ----------------------------------------------------------
    // Tab switching
    // ----------------------------------------------------------
    var tabButtons = document.querySelectorAll('.tab-btn');
    var tabContents = document.querySelectorAll('.tab-content');

    tabButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var tabId = this.getAttribute('data-tab');
            tabButtons.forEach(function (b) { b.classList.remove('active'); });
            tabContents.forEach(function (c) { c.classList.remove('active'); });
            this.classList.add('active');
            document.getElementById('tab-' + tabId).classList.add('active');
        });
    });

    // ----------------------------------------------------------
    // Info bubble links — open in default browser
    // ----------------------------------------------------------
    document.addEventListener('click', function (e) {
        var bubble = e.target.closest('.info-link');
        if (bubble && bubble.dataset.url) {
            try {
                EditAccelBridge.cs.openURLInDefaultBrowser(bubble.dataset.url);
            } catch (err) {
                window.open(bubble.dataset.url, '_blank');
            }
        }
    });

    // ----------------------------------------------------------
    // Settings panel
    // ----------------------------------------------------------
    document.getElementById('btn-settings').addEventListener('click', function () {
        EditAccelSettings.populateUI();
        document.getElementById('settings-overlay').style.display = 'flex';
    });

    document.getElementById('settings-close').addEventListener('click', function () {
        document.getElementById('settings-overlay').style.display = 'none';
    });

    document.getElementById('settings-save').addEventListener('click', function () {
        EditAccelSettings.saveFromUI();
        document.getElementById('settings-overlay').style.display = 'none';
    });

    document.getElementById('settings-overlay').addEventListener('click', function (e) {
        if (e.target === this) {
            this.style.display = 'none';
        }
    });

    // ----------------------------------------------------------
    // Dependency check
    // ----------------------------------------------------------
    function runDepCheck(targetEl) {
        var DepChecker = EditAccelBridge.getDepChecker();
        if (!DepChecker) {
            targetEl.innerHTML = '<span style="color:#EF5350;">Failed to load dependency checker</span>';
            return;
        }
        targetEl.innerHTML = '<span style="color:#999;">Checking...</span>';

        var settings = EditAccelSettings.getAll();
        DepChecker.checkAll({
            ytdlpPath: settings.ytdlpPath || undefined,
            rembgPath: settings.rembgPath || undefined,
            pexelsKey: settings.pexelsKey,
            pixabayKey: settings.pixabayKey
        }).then(function (results) {
            var html = '';
            var hasCriticalFail = false;
            results.forEach(function (r) {
                var icon = r.ok ? '<span class="dep-ok">&#10003;</span>' : '<span class="dep-fail">&#10007;</span>';
                html += '<div class="dep-row">' + icon + ' <strong>' + r.name + '</strong> &mdash; ' + r.message + '</div>';
                if (!r.ok && r.critical) hasCriticalFail = true;
            });
            targetEl.innerHTML = html;

            // Update warning banner
            var banner = document.getElementById('dep-warning-banner');
            if (hasCriticalFail) {
                banner.style.display = 'block';
                banner.innerHTML = '&#9888; Some dependencies are missing. Open Settings to check.';
            } else {
                banner.style.display = 'none';
            }
        });
    }

    document.getElementById('dep-check-btn').addEventListener('click', function () {
        runDepCheck(document.getElementById('dep-check-results'));
    });

    // ----------------------------------------------------------
    // Error modal
    // ----------------------------------------------------------
    document.getElementById('error-close').addEventListener('click', function () {
        document.getElementById('error-overlay').style.display = 'none';
    });

    document.getElementById('error-dismiss').addEventListener('click', function () {
        document.getElementById('error-overlay').style.display = 'none';
    });

    document.getElementById('error-copy').addEventListener('click', function () {
        var details = document.getElementById('error-details').textContent;
        try {
            var textarea = document.createElement('textarea');
            textarea.value = details;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this.textContent = 'Copied!';
            var btn = this;
            setTimeout(function () { btn.textContent = 'Copy Log'; }, 2000);
        } catch (e) {
            console.error('Copy failed:', e);
        }
    });

    document.getElementById('error-overlay').addEventListener('click', function (e) {
        if (e.target === this) {
            this.style.display = 'none';
        }
    });

    // ----------------------------------------------------------
    // Welcome / First-run flow
    // ----------------------------------------------------------
    function showWelcome() {
        document.getElementById('welcome-overlay').style.display = 'flex';

        // Run dep check in welcome panel
        runDepCheck(document.getElementById('welcome-dep-results'));
    }

    document.getElementById('welcome-done').addEventListener('click', function () {
        // Save optional API keys from welcome screen
        var pexelsKey = document.getElementById('welcome-pexels-key').value.trim();
        var pixabayKey = document.getElementById('welcome-pixabay-key').value.trim();
        if (pexelsKey) EditAccelSettings.set('pexelsKey', pexelsKey);
        if (pixabayKey) EditAccelSettings.set('pixabayKey', pixabayKey);

        EditAccelSettings.markSetupComplete();
        document.getElementById('welcome-overlay').style.display = 'none';
    });

    // ----------------------------------------------------------
    // Health check & status
    // ----------------------------------------------------------
    function updateStatus() {
        EditAccelBridge.healthCheck().then(function (result) {
            document.getElementById('header-status').textContent = result.sequenceName;
            document.getElementById('header-status').style.color = '#00BFA5';
        }).catch(function () {
            document.getElementById('header-status').textContent = 'No sequence';
            document.getElementById('header-status').style.color = '#EF5350';
        });
    }

    // ----------------------------------------------------------
    // Initialize everything
    // ----------------------------------------------------------
    function init() {
        EditAccelBridge.loadNodeModules();
        EditAccelSettings.load();

        MOGRTTab.init();
        VideoTab.init();
        ImageTab.init();
        RecommendTab.init();
        PeriodsTab.init();

        // Settings: Add Preset button (Periods tab settings)
        var addPresetBtn = document.getElementById('set-presets-add');
        if (addPresetBtn) {
            addPresetBtn.addEventListener('click', function () {
                var presets = EditAccelSettings.get('periodsPresets') || [];
                presets.push({ name: '', prompt: '' });
                EditAccelSettings.set('periodsPresets', presets);
                EditAccelSettings.populateUI();
            });
        }
        PeriodsTab.init();

        // Settings: Add Preset button (Periods tab settings)
        var addPresetBtn = document.getElementById('set-presets-add');
        if (addPresetBtn) {
            addPresetBtn.addEventListener('click', function () {
                var presets = EditAccelSettings.get('periodsPresets') || [];
                presets.push({ name: '', prompt: '' });
                EditAccelSettings.set('periodsPresets', presets);
                EditAccelSettings.populateUI();
            });
        }

        updateStatus();
        setInterval(updateStatus, 5000);

        // First-run check
        if (!EditAccelSettings.isSetupComplete()) {
            showWelcome();
        } else {
            // Run dep check silently to update warning banner
            runDepCheck(document.getElementById('dep-check-results'));
        }
    }

    // Wait for DOM
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
