<?php
/**
 * Plugin Name:       OIS Sign
 * Plugin URI:        https://github.com/PRYSYM/ois-sign
 * Description:       Sign your posts with a hardware-backed OIS identity. Adds a "Sign this post" button to the Gutenberg editor and embeds an <oisig> block at the end of the post.
 * Version:           0.1.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            PRYSYM
 * License:           MIT
 * License URI:       https://opensource.org/licenses/MIT
 * Text Domain:       ois-sign
 */

if (!defined('ABSPATH')) {
    exit;
}

define('OIS_SIGN_VERSION', '0.1.0');
define('OIS_SIGN_DIR', plugin_dir_path(__FILE__));
define('OIS_SIGN_URL', plugin_dir_url(__FILE__));

/**
 * Register the Gutenberg block (sidebar / inspector control).
 */
function ois_sign_register_block() {
    register_block_type(OIS_SIGN_DIR . 'block');
}
add_action('init', 'ois_sign_register_block');

/**
 * Allow the <oisig> custom element through wp_kses content filtering so
 * Gutenberg doesn't strip it on save.
 */
function ois_sign_allow_oisig_tag($allowed_tags, $context) {
    if ($context !== 'post') {
        return $allowed_tags;
    }
    $allowed_tags['oisig'] = array(
        'data-version'         => true,
        'data-symbol-id'       => true,
        'data-alias'           => true,
        'data-key-id'          => true,
        'data-scope'           => true,
        'data-content-hash'    => true,
        'data-signed-at'       => true,
        'data-signature'       => true,
        'data-mode'            => true,
        'data-discovery'       => true,
        'data-public-key-spki' => true,
        'data-auth-data'       => true,
        'data-client-data'     => true,
        'hidden'               => true,
    );
    return $allowed_tags;
}
add_filter('wp_kses_allowed_html', 'ois_sign_allow_oisig_tag', 10, 2);

/**
 * Settings page — set the discovery server URL used by the editor.
 */
function ois_sign_settings_page() {
    add_options_page(
        'OIS Sign',
        'OIS Sign',
        'manage_options',
        'ois-sign',
        'ois_sign_render_settings_page'
    );
}
add_action('admin_menu', 'ois_sign_settings_page');

function ois_sign_register_settings() {
    register_setting('ois_sign', 'ois_sign_discovery_url', array(
        'type' => 'string',
        'sanitize_callback' => 'esc_url_raw',
        'default' => 'https://ois-discovery.kathirpsmy.workers.dev',
    ));
    register_setting('ois_sign', 'ois_sign_inline_key', array(
        'type' => 'boolean',
        'sanitize_callback' => 'rest_sanitize_boolean',
        'default' => false,
    ));
}
add_action('admin_init', 'ois_sign_register_settings');

function ois_sign_render_settings_page() {
    if (!current_user_can('manage_options')) return;
    ?>
    <div class="wrap">
        <h1>OIS Sign</h1>
        <form action="options.php" method="post">
            <?php settings_fields('ois_sign'); ?>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row">
                        <label for="ois_sign_discovery_url">Discovery server URL</label>
                    </th>
                    <td>
                        <input
                            type="url"
                            id="ois_sign_discovery_url"
                            name="ois_sign_discovery_url"
                            value="<?php echo esc_attr(get_option('ois_sign_discovery_url')); ?>"
                            class="regular-text"
                        />
                        <p class="description">
                            Where readers' verifiers should look up your public key.
                            Leave blank to require inline-key embedding.
                        </p>
                    </td>
                </tr>
                <tr>
                    <th scope="row">
                        <label for="ois_sign_inline_key">Embed public key inline</label>
                    </th>
                    <td>
                        <input
                            type="checkbox"
                            id="ois_sign_inline_key"
                            name="ois_sign_inline_key"
                            value="1"
                            <?php checked(get_option('ois_sign_inline_key'), true); ?>
                        />
                        <p class="description">
                            Adds ~120 bytes per signed post but allows fully offline verification.
                        </p>
                    </td>
                </tr>
            </table>
            <?php submit_button(); ?>
        </form>
    </div>
    <?php
}

/**
 * Pass plugin settings to the block editor.
 */
function ois_sign_pass_settings($settings) {
    $settings['oisSign'] = array(
        'discoveryUrl'  => get_option('ois_sign_discovery_url', ''),
        'inlineKey'     => (bool) get_option('ois_sign_inline_key', false),
        'libUrl'        => OIS_SIGN_URL . 'lib/sign-core/index.js',
    );
    return $settings;
}
add_filter('block_editor_settings_all', 'ois_sign_pass_settings');
