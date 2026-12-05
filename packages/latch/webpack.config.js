const path = require('path');
const { merge } = require('webpack-merge');
const baseConfig = require('@splunk/webpack-configs/base.config').default;

const DEBUG = process.env.NODE_ENV !== 'production';

module.exports = merge(baseConfig, {
    entry: {
        latch_app: path.join(__dirname, 'src/index.tsx'),
    },
    output: {
        // Splunk Web serves an app's compiled bundles from appserver/static.
        // This build writes straight into the Splunk app package so no copy
        // step is needed between "frontend build" and "Splunk app contents".
        //
        // As of Splunk Enterprise 10.4, custom Mako view templates are
        // deprecated (apps should no longer ship their own
        // appserver/templates/*.html). The current supported pattern
        // (@splunk/create >= 11.0.0) instead references a platform-provided
        // template, `pages/splunk_ui_app.html`, which resolves an entry
        // bundle by the view's own name under appserver/static/pages/ — so
        // the entry filename must be fixed (matching the view name), not
        // content-hashed. Lazily-loaded chunks are unaffected and keep
        // base.config's content-hashed chunkFilename.
        path: path.resolve(__dirname, '../../splunk-app/latch/appserver/static/pages'),
        filename: '[name].js',
        // 'auto' derives the base URL for lazily-loaded chunks from the
        // executing <script> tag's own src, so it resolves correctly
        // regardless of locale prefix or Splunk Web root path.
        publicPath: 'auto',
        clean: true,
    },
    module: {
        rules: [
            {
                // The app's images (the LATCH logo, the header's corner icon):
                // emitted beside the bundle under their own names. This rule
                // follows the base config's and overrides its file name,
                // which doubles the dot before the extension ("<hash>..png").
                test: /\.png$/,
                type: 'asset/resource',
                generator: { filename: '[name].[contenthash][ext]' },
            },
        ],
    },
    // Source maps are omitted from the production build so the release
    // package never ships source alongside compiled output (see README /
    // SECURITY.md). Development builds keep a fast eval map for local work.
    devtool: DEBUG ? 'eval-source-map' : false,
    resolve: {
        extensions: ['.js', '.jsx', '.ts', '.tsx'],
    },
});
