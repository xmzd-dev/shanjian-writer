<?php
namespace TypechoPlugin\ShanjianWriter;

use Typecho\Common;
use Typecho\Plugin as Hooks;
use Typecho\Plugin\PluginInterface;
use Typecho\Widget\Helper\Form;
use Typecho\Widget\Helper\Form\Element\Select;
use Utils\Helper;
use Widget\Options;
use Widget\User;
use Widget\Security;

if (!defined('__TYPECHO_ROOT_DIR__')) {
    exit;
}

/**
 * 山间写作 · Markdown 双栏、沉浸写作与发布工作台，支持图床、附件和快速分类。
 *
 * @package 山间写作
 * @author Shanjian
 * @version 1.0.0
 * @link https://github.com/xiaoming1588/shanjian-writer
 */
class Plugin implements PluginInterface
{
    public const ACTION = 'shanjian-writer-category';
    private const VERSION = '1.0.0';

    public static function activate()
    {
        Hooks::factory('admin/write-post.php')->bottom = __CLASS__ . '::editor';
        Hooks::factory('Widget\Base\Contents')->contentEx = __CLASS__ . '::cards';
        Hooks::factory('Widget\Archive')->footer = __CLASS__ . '::reader';
        Helper::addAction(self::ACTION, Category::class);
        return '已启用山间写作，请进入「撰写文章」体验。';
    }

    public static function deactivate()
    {
        Helper::removeAction(self::ACTION);
    }

    public static function config(Form $form)
    {
        $form->addInput(new Select('layout', [
            'c' => 'C · 发布工作台', 'a' => 'A · 双栏对照',
            'b' => 'B · 沉浸写作', 'native' => '原生编辑器（手动打开山间写作）'
        ], 'c', '默认布局', '仅接管 Markdown 文章。切换布局不会改动文章格式，页面和旧 HTML 文章沿用原生编辑器。'));
        $form->addInput(new Select('auto', [
            'site' => '跟随 Typecho 设置', 'on' => '自动保存', 'off' => '只手动保存'
        ], 'site', '服务器草稿', '启用自动保存后，停止输入约 5 秒即向本站保存草稿或修订版。手动保存可使用 Ctrl / ⌘ + S。'));
    }

    public static function personalConfig(Form $form)
    {
    }

    private static function picks(Options $options): array
    {
        $class = \TypechoPlugin\ShanjianCollection\Plugin::class;
        if (!isset($options->plugins['activated']['ShanjianCollection'])
            || !is_callable([$class, 'items'])) {
            return [];
        }
        $types = ['book' => ['书', '我的书架'], 'anime' => ['漫', '动漫追番'], 'food' => ['食', '寻味食记']];
        $out = [];
        try {
            $items = $class::items();
        } catch (\Throwable $ignored) {
            error_log('[ShanjianWriter] collection event=read_failed');
            return [];
        }
        if (!is_array($items)) {
            return [];
        }
        foreach ($items as $item) {
            if (!is_array($item) || !is_string($item['type'] ?? null)
                || !is_scalar($item['id'] ?? null) || !is_string($item['title'] ?? null)) {
                continue;
            }
            $kind = $types[$item['type'] ?? ''] ?? null;
            $id = (string) ($item['id'] ?? '');
            if (!$kind || !preg_match('/^[a-zA-Z0-9._-]{1,64}$/D', $id) || trim($item['title']) === '') {
                continue;
            }
            $creator = is_scalar($item['creator'] ?? null) ? (string) $item['creator'] : '';
            $status = is_scalar($item['status'] ?? null) ? (string) $item['status'] : '';
            $out[] = [$kind[0], $item['title'], $kind[1], $id, $creator, $item['type'],
                self::publicUrl($item['cover'] ?? ''), self::publicUrl($item['link'] ?? ''), $status];
        }
        return $out;
    }

    private static function publicUrl($url): string
    {
        if (!is_string($url) || preg_match('/[\x00-\x20\\\\]/', $url)) return '';
        return preg_match('~^/(?!/)|^https?://[^/]+~i', $url) ? $url : '';
    }

    /** 仅处理独占段落的拾光链接，以及旧收藏插件未解析的单条展示位。 */
    public static function cards($html)
    {
        if (!is_string($html) || (strpos($html, '#sj-pick-') === false && strpos($html, 'data-sj-item') === false)) return $html;
        $list = array_column(self::picks(Options::alloc()), null, 3);
        $pat = '~<(pre|code|script|style)\b[^>]*>.*?</\1>(*SKIP)(*F)'
             . '|<p>\s*<a\s+href=["\x27]#sj-pick-([a-z0-9._-]{1,64})["\x27][^>]*>[^<]*</a>\s*</p>'
             . '|<div\s+class=["\x27]shanjian-collection-slot["\x27]\s+data-sj-item=["\x27]([a-z0-9._-]{1,64})["\x27]\s*>\s*</div>~is';
        return preg_replace_callback($pat, static function ($m) use ($list) {
            $id = $m[3] ?? $m[2];
            if (!isset($list[$id])) return isset($m[3]) ? '<p class="sjw-missing">此条拾光收藏暂不可用</p>' : strip_tags($m[0], '<p>');
            [$badge, $title, $kind, , $creator, $type, $cover, $url, $status] = $list[$id];
            $h = static fn($s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $pic = $cover !== '' ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="'.$h($cover).'">' : '';
            $label = $url !== '' ? '<a href="'.$h($url).'" target="_blank" rel="noopener noreferrer">'.$h($title).' ↗</a>' : $h($title);
            return '<div class="sjw-card" data-pick="'.$h($id).'"><span class="sjw-art">'.$h($badge).$pic.'</span>'
                . '<div><small>'.$h($kind.($status !== '' ? ' · '.$status : '')).'</small><strong>'.$label.'</strong>'
                . ($creator !== '' ? '<span>'.$h($creator).'</span>' : '').'</div></div>';
        }, $html) ?? $html;
    }

    /** Read once per hook. A partial upload must not interrupt page rendering. */
    private static function assets(Options $options, array $files): array
    {
        $manifest = __DIR__ . '/Assets.php';
        $versions = [];
        if (is_file($manifest) && is_readable($manifest)) {
            ob_start();
            try {
                $loaded = @include $manifest;
                if (is_array($loaded)) {
                    $versions = $loaded;
                }
            } catch (\Throwable $ignored) {
                // The file may be mid-transfer or syntactically incomplete.
            } finally {
                ob_end_clean();
            }
        }
        $base = rtrim($options->pluginUrl, '/') . '/ShanjianWriter/';
        $urls = [];
        foreach ($files as $file) {
            $version = $versions[$file] ?? null;
            if (!is_string($version) || strpos($version, self::VERSION . '-') !== 0
                || !preg_match('/^\d+\.\d+\.\d+-[a-f0-9]{16}$/D', $version)) {
                $mtime = @filemtime(__DIR__ . '/' . $file);
                $version = self::VERSION . ($mtime ? '-' . $mtime : '');
            }
            $urls[$file] = $base . $file . '?v=' . $version;
        }
        return $urls;
    }

    public static function reader()
    {
        $assets = self::assets(Options::alloc(), ['reader.css', 'bridge.js', 'reader.js']);
        $url = static fn($file) => htmlspecialchars($assets[$file], ENT_QUOTES, 'UTF-8');
        echo '<link rel="stylesheet" href="', $url('reader.css'), '">',
            '<script defer src="', $url('bridge.js'), '" data-reader="', $url('reader.js'), '"></script>';
    }

    /** 编辑修订版时表单使用原文 cid，分类、标签和附加信息应取自修订版。 */
    private static function revision($post)
    {
        $draft = $post->draft;
        $cid = (int) ($draft['cid'] ?? 0);
        if (!$cid || $post->type !== 'post' || $cid === (int) $post->cid) {
            return null;
        }
        $db = \Typecho\Db::get();
        $meta = ['categories' => [], 'tags' => [], 'fields' => []];
        $rows = $db->fetchAll($db->select('table.metas.mid', 'table.metas.name', 'table.metas.type')
            ->from('table.metas')->join('table.relationships', 'table.relationships.mid = table.metas.mid')
            ->where('table.relationships.cid = ?', $cid));
        foreach ($rows as $row) {
            if ($row['type'] === 'category') {
                $meta['categories'][] = (string) $row['mid'];
            } elseif ($row['type'] === 'tag') {
                $meta['tags'][] = $row['name'];
            }
        }
        $fields = $db->fetchAll($db->select('name', 'str_value')->from('table.fields')->where('cid = ?', $cid)
            ->where('name IN ?', ['sj_cover', 'sj_password_until', 'sj_type', 'sj_city', 'sj_restaurant', 'sj_dishes', 'sj_price', 'sj_visit_date']));
        foreach ($fields as $field) {
            $meta['fields'][$field['name']] = (string) $field['str_value'];
        }
        return $meta;
    }

    public static function editor($post)
    {
        $options = Options::alloc();
        $user = User::alloc();
        if (!$options->markdown || ($post->have() && !$post->isMarkdown) || !$user->pass('contributor', true)) {
            return;
        }
        $settings = $options->plugin('ShanjianWriter');
        $auto = $settings->auto ?? 'site';
        $edit = $user->pass('editor', true);
        $assets = self::assets($options, ['host.js', 'writer.js', 'writer.css']);
        $config = [
            'slug' => (string) ($post->slug ?? ''),
            'layout' => $settings->layout ?? 'c',
            'auto' => $auto === 'on' || ($auto === 'site' && $options->autoSave),
            'user' => (int) $user->uid,
            'site' => (string) $options->siteUrl,
            'categoryUrl' => $edit ? Security::alloc()->getIndex('/action/' . self::ACTION) : '',
            'defaultCategory' => (int) $options->defaultCategory,
            'offset' => (int) $options->timezone,
            'serverTime' => time(),
            'webp' => in_array('webp', $options->allowedAttachmentTypes, true),
            'picks' => self::picks($options),
            'revision' => self::revision($post),
            'published' => $post->have() && $post->type === 'post',
            'js' => $assets['writer.js'],
            'css' => $assets['writer.css']
        ];
        echo '<script type="application/json" id="sj-writer-options">',
            json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE),
            '</script><script defer src="', htmlspecialchars($assets['host.js'], ENT_QUOTES, 'UTF-8'), '"></script>';
    }
}
