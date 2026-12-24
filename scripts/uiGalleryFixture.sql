-- Fills the simulator's library for scripts/uiGallery.sh. Never runs against real data.
-- Copies of the imported videos, so every row has a first frame on disk.
WITH RECURSIVE
    n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 15),
    source AS (
        SELECT *, row_number() OVER (ORDER BY id) - 1 AS position, count(*) OVER () AS total
        FROM videos
        WHERE id NOT LIKE 'gallery-%' AND thumbnail_uri <> ''
    )
INSERT OR IGNORE INTO videos (
    id, asset_id, filename, thumbnail_uri, duration, captured_at, captured_at_manual,
    ski_resort_name, memo, title, techniques, is_file_available, is_favorite,
    storage_mode, created_at, updated_at
)
SELECT
    'gallery-' || i,
    'gallery-asset-' || i,
    'gallery_' || i || '.mov',
    -- One missing first frame, to see the placeholder
    CASE WHEN i = 6 THEN '' ELSE thumbnail_uri END,
    12 + i * 9,
    CAST(strftime('%s', 'now') AS INTEGER) - ((i / 2) * 4 + 1) * 86400 + i * 1200,
    1,
    CASE i % 4
        WHEN 0 THEN 'ニセコマウンテンリゾート グラン・ヒラフ'
        WHEN 1 THEN '白馬八方尾根スキー場'
        WHEN 2 THEN '山形蔵王温泉スキー場'
    END,
    '',
    CASE WHEN i % 5 = 2 THEN '中斜面の小回り、板の返りを待ってから次のターンに入る練習' END,
    CASE WHEN i % 2 = 0 THEN '["小回り","コブ"]' ELSE '["大回り","カービング"]' END,
    1,
    CASE WHEN i % 5 IN (0, 2) THEN 1 ELSE 0 END,
    'reference',
    strftime('%s', 'now'),
    strftime('%s', 'now')
FROM n JOIN source ON source.position = n.i % source.total;

INSERT OR IGNORE INTO favorite_resorts (name) VALUES ('白馬八方尾根スキー場');

INSERT OR IGNORE INTO diary_entries (
    date_key, ski_resort_name, weather, snow_condition, impressions, temperature,
    companions, fatigue_level, expenses, number_of_runs, created_at, updated_at
) VALUES (
    strftime('%Y-%m-%d', 'now', 'localtime', '-1 day'),
    '白馬八方尾根スキー場', 'sunny', '["powder","packed"]',
    '朝は締まったバーン、昼からは少し緩んだ。外足に乗り続ける感覚がつかめた。',
    -4, '田中コーチ', 3, 6500, 14, strftime('%s', 'now'), strftime('%s', 'now')
);
