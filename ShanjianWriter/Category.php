<?php
namespace TypechoPlugin\ShanjianWriter;

use Typecho\Common;
use Typecho\Db;
use Typecho\Validate;
use Widget\Metas\Category\Edit;

if (!defined('__TYPECHO_ROOT_DIR__')) {
    exit;
}

/** 复用 Typecho 分类编辑组件的编辑权限、排序和写入。仅可追加顶层分类。 */
class Category extends Edit
{
    private string $writerStage = 'start';
    private string $writerDriver = 'unknown';

    public function action()
    {
        $this->user->pass('editor');
        $this->security->protect();
        if (!$this->request->isPost() || !$this->request->isAjax()) {
            $this->response->throwJson(['error' => '请从文章编辑器创建分类。']);
            return;
        }
        $input = $this->request->get('name');
        $name = is_string($input) ? self::canonical($input) : '';
        $slug = Common::slugName($name);
        if (!$name || !preg_match('/^.{1,32}$/usD', $name) || !Validate::xssCheck($name)
            || preg_match('/[<>\/\\\\\x00-\x1f]/u', $name) || !$slug) {
            $this->response->throwJson(['error' => '请填写有效的分类名称，最多 32 个字符。']);
            return;
        }
        $result = $this->createOrReuse($name, $slug);
        // throwJson may exit immediately. Finish the transaction and unlock first.
        $this->response->throwJson($result);
    }

    private static function canonical(string $name): string
    {
        if (class_exists(\Normalizer::class)) {
            $name = \Normalizer::normalize($name, \Normalizer::FORM_KC) ?: $name;
        } else {
            $name = mb_convert_kana($name, 'as', 'UTF-8');
        }
        return trim((string) preg_replace('/\s+/u', ' ', $name));
    }

    // Use the writer connection for checks as well as INSERT, even with read replicas.
    private function onWriter($query)
    {
        return $this->db->query($query->prepare((string) $query), Db::WRITE);
    }

    private function createOrReuse(string $name, string $slug): array
    {
        $this->writerStage = 'start';
        $this->writerDriver = 'unknown';
        try {
            return $this->writeCategory($name, $slug);
        } catch (\Throwable $e) {
            $kind = $e instanceof Db\Adapter\ConnectionException ? 'connection_failed'
                : ($e instanceof Db\Exception ? 'database_error' : 'operation_failed');
            return $this->failure($kind, '暂时无法保存分类，请刷新分类列表后重试。');
        }
    }

    // Only fixed internal labels are logged. DB exception messages may include
    // SQL, names or connection details. The reference is for support only.
    private function logFailure(string $kind): string
    {
        $ref = substr(str_replace('.', '', uniqid('', true)), -10);
        error_log(sprintf('[ShanjianWriter] category ref=%s driver=%s stage=%s event=%s',
            $ref, $this->writerDriver, $this->writerStage, $kind));
        return $ref;
    }

    private function failure(string $kind, string $message): array
    {
        $ref = $this->logFailure($kind);
        return ['error' => $message . '（编号 ' . $ref . '）'];
    }

    private function writeCategory(string $name, string $slug): array
    {
        $db = $this->db;
        $driver = strtolower($db->getAdapterName());
        $this->writerStage = 'lock';
        // One lock for all root categories, since distinct slugs also share the order counter.
        if (strpos($driver, 'mysql') !== false) {
            $this->writerDriver = 'mysql';
            $key = 'sjw_cat_' . substr(hash('sha256', $db->getPrefix()), 0, 24);
            $row = $db->fetchRow($db->query("SELECT GET_LOCK('$key', 5) AS acquired", Db::WRITE));
            if ((int) ($row['acquired'] ?? 0) !== 1) {
                return $this->failure(isset($row['acquired']) ? 'lock_timeout' : 'lock_failed',
                    '分类正在更新，请稍后重试。');
            }
            try {
                return $this->insertLocked($name, $slug);
            } finally {
                $previous = $this->writerStage;
                $this->writerStage = 'unlock';
                try {
                    $released = $db->fetchRow($db->query("SELECT RELEASE_LOCK('$key') AS released", Db::WRITE));
                    if ((int) ($released['released'] ?? 0) !== 1) {
                        $this->logFailure('unlock_failed');
                    }
                } catch (\Throwable $ignored) {
                    $this->logFailure('unlock_failed');
                }
                $this->writerStage = $previous;
            }
        }
        $sqlite = strpos($driver, 'sqlite') !== false;
        if (!$sqlite && strpos($driver, 'pgsql') === false) {
            return $this->failure('unsupported_driver', '请通过 Typecho 分类管理添加分类。');
        }
        $this->writerDriver = $sqlite ? 'sqlite' : 'pgsql';
        if ($sqlite) {
            $db->query('PRAGMA busy_timeout = 5000', Db::WRITE);
        }
        $db->query($sqlite ? 'BEGIN IMMEDIATE' : 'BEGIN', Db::WRITE);
        try {
            if (!$sqlite) {
                $db->query("SET LOCAL lock_timeout = '5s'", Db::WRITE);
                $db->query('SELECT pg_advisory_xact_lock(1936357219, 1)', Db::WRITE);
            }
            $result = $this->insertLocked($name, $slug);
            $this->writerStage = 'commit';
            $db->query('COMMIT', Db::WRITE);
            return $result;
        } catch (\Throwable $e) {
            try {
                $db->query('ROLLBACK', Db::WRITE);
            } catch (\Throwable $ignored) {
                $this->logFailure('rollback_failed');
            }
            throw $e;
        }
    }

    private function insertLocked(string $name, string $slug): array
    {
        $this->writerStage = 'lookup';
        $query = $this->db->select('mid', 'name', 'order')->from('table.metas')
            ->where('type = ?', 'category')->where('parent = ?', 0)->order('mid', Db::SORT_ASC);
        $key = mb_strtolower($name, 'UTF-8');
        $order = 0;
        foreach ($this->db->fetchAll($this->onWriter($query)) as $row) {
            if (mb_strtolower(self::canonical((string) $row['name']), 'UTF-8') === $key) {
                return ['id' => (int) $row['mid'], 'name' => $row['name'], 'exists' => true];
            }
            $order = max($order, (int) $row['order']);
        }
        $conflict = $this->select()->where('type = ?', 'category')->where('slug = ?', $slug)->limit(1);
        if (strtolower($slug) === 'moments' || $this->db->fetchRow($this->onWriter($conflict))) {
            return ['error' => '分类别名已被占用或保留，请换一个名称，或到分类管理指定别名。'];
        }
        $this->writerStage = 'insert';
        $id = $this->insert([
            'type' => 'category', 'parent' => 0, 'name' => $name, 'slug' => $slug,
            'description' => '', 'order' => $order + 1
        ]);
        return ['id' => (int) $id, 'name' => $name, 'exists' => false];
    }
}
