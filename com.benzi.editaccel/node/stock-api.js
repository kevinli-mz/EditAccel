/**
 * EditAccel — Stock API Client
 * Searches Pexels and Pixabay for free stock images and videos.
 */
'use strict';

var https = require('https');

var StockAPI = {

    /**
     * Search Pexels for images.
     * @param {string} query
     * @param {string} apiKey
     * @param {number} perPage (default 5)
     * @param {function} callback - callback(err, results[])
     */
    searchPexelsImages: function (query, apiKey, perPage, callback) {
        perPage = perPage || 5;
        var options = {
            hostname: 'api.pexels.com',
            path: '/v1/search?query=' + encodeURIComponent(query) + '&per_page=' + perPage,
            headers: { 'Authorization': apiKey }
        };

        StockAPI._httpGet(options, function (err, data) {
            if (err) return callback(err);
            try {
                var parsed = JSON.parse(data);
                var results = (parsed.photos || []).map(function (photo) {
                    return {
                        source: 'Pexels',
                        id: photo.id,
                        description: photo.alt || photo.url,
                        thumbnailUrl: photo.src.small,
                        downloadUrl: photo.src.original,
                        previewUrl: photo.src.medium,
                        photographer: photo.photographer,
                        width: photo.width,
                        height: photo.height
                    };
                });
                callback(null, results);
            } catch (e) {
                callback('Pexels parse error: ' + e.message);
            }
        });
    },

    /**
     * Search Pexels for videos.
     */
    searchPexelsVideos: function (query, apiKey, perPage, callback) {
        perPage = perPage || 5;
        var options = {
            hostname: 'api.pexels.com',
            path: '/videos/search?query=' + encodeURIComponent(query) + '&per_page=' + perPage,
            headers: { 'Authorization': apiKey }
        };

        StockAPI._httpGet(options, function (err, data) {
            if (err) return callback(err);
            try {
                var parsed = JSON.parse(data);
                var results = (parsed.videos || []).map(function (video) {
                    // Pick the best quality video file
                    var files = video.video_files || [];
                    var best = files.reduce(function (a, b) {
                        return (a.width || 0) > (b.width || 0) ? a : b;
                    }, files[0] || {});
                    return {
                        source: 'Pexels',
                        id: video.id,
                        description: video.url,
                        thumbnailUrl: video.image,
                        downloadUrl: best.link || '',
                        previewUrl: video.image,
                        duration: video.duration,
                        width: best.width,
                        height: best.height
                    };
                });
                callback(null, results);
            } catch (e) {
                callback('Pexels video parse error: ' + e.message);
            }
        });
    },

    /**
     * Search Pixabay for images.
     */
    searchPixabayImages: function (query, apiKey, perPage, callback) {
        perPage = perPage || 5;
        var path = '/api/?key=' + encodeURIComponent(apiKey) +
                   '&q=' + encodeURIComponent(query) +
                   '&per_page=' + perPage +
                   '&image_type=all';
        var options = {
            hostname: 'pixabay.com',
            path: path
        };

        StockAPI._httpGet(options, function (err, data) {
            if (err) return callback(err);
            try {
                var parsed = JSON.parse(data);
                var results = (parsed.hits || []).map(function (img) {
                    return {
                        source: 'Pixabay',
                        id: img.id,
                        description: img.tags || '',
                        thumbnailUrl: img.previewURL,
                        downloadUrl: img.largeImageURL,
                        previewUrl: img.webformatURL,
                        photographer: img.user,
                        width: img.imageWidth,
                        height: img.imageHeight
                    };
                });
                callback(null, results);
            } catch (e) {
                callback('Pixabay parse error: ' + e.message);
            }
        });
    },

    /**
     * Search Pixabay for videos.
     */
    searchPixabayVideos: function (query, apiKey, perPage, callback) {
        perPage = perPage || 5;
        var path = '/api/videos/?key=' + encodeURIComponent(apiKey) +
                   '&q=' + encodeURIComponent(query) +
                   '&per_page=' + perPage;
        var options = {
            hostname: 'pixabay.com',
            path: path
        };

        StockAPI._httpGet(options, function (err, data) {
            if (err) return callback(err);
            try {
                var parsed = JSON.parse(data);
                var results = (parsed.hits || []).map(function (vid) {
                    var vidFiles = vid.videos || {};
                    var large = vidFiles.large || vidFiles.medium || vidFiles.small || {};
                    return {
                        source: 'Pixabay',
                        id: vid.id,
                        description: vid.tags || '',
                        thumbnailUrl: vid.picture_id ?
                            'https://i.vimeocdn.com/video/' + vid.picture_id + '_295x166.jpg' : '',
                        downloadUrl: large.url || '',
                        previewUrl: vid.picture_id ?
                            'https://i.vimeocdn.com/video/' + vid.picture_id + '_640x360.jpg' : '',
                        duration: vid.duration,
                        width: large.width,
                        height: large.height
                    };
                });
                callback(null, results);
            } catch (e) {
                callback('Pixabay video parse error: ' + e.message);
            }
        });
    },

    /**
     * Combined search — queries both Pexels and Pixabay, merges results.
     *
     * @param {string} query
     * @param {string} mediaType - 'image' or 'video'
     * @param {object} keys - { pexels: '...', pixabay: '...' }
     * @param {number} perPage
     * @param {function} callback - callback(err, mergedResults[])
     */
    search: function (query, mediaType, keys, perPage, callback) {
        perPage = perPage || 5;
        var results = [];
        var pending = 0;
        var errors = [];

        function done() {
            pending--;
            if (pending <= 0) {
                if (results.length === 0 && errors.length > 0) {
                    return callback(errors.join('; '));
                }
                callback(null, results);
            }
        }

        if (keys.pexels) {
            pending++;
            var pexelsFn = mediaType === 'video' ?
                StockAPI.searchPexelsVideos : StockAPI.searchPexelsImages;
            pexelsFn(query, keys.pexels, perPage, function (err, res) {
                if (err) errors.push(err);
                else results = results.concat(res);
                done();
            });
        }

        if (keys.pixabay) {
            pending++;
            var pixabayFn = mediaType === 'video' ?
                StockAPI.searchPixabayVideos : StockAPI.searchPixabayImages;
            pixabayFn(query, keys.pixabay, perPage, function (err, res) {
                if (err) errors.push(err);
                else results = results.concat(res);
                done();
            });
        }

        if (pending === 0) {
            callback('No API keys configured. Please add Pexels or Pixabay API keys in Settings.');
        }
    },

    /** Internal HTTPS GET helper. */
    _httpGet: function (options, callback) {
        var req = https.get(options, function (res) {
            var body = '';
            res.on('data', function (chunk) { body += chunk; });
            res.on('end', function () {
                if (res.statusCode !== 200) {
                    return callback('HTTP ' + res.statusCode + ': ' + body.substring(0, 200));
                }
                callback(null, body);
            });
        });
        req.on('error', function (err) {
            callback('Request error: ' + err.message);
        });
        req.setTimeout(15000, function () {
            req.abort();
            callback('Request timed out');
        });
    }
};

module.exports = StockAPI;
