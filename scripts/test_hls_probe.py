import unittest
from hls_probe import parse_manifest


class ManifestTests(unittest.TestCase):
    def test_reject_html_disguised_as_m3u8(self):
        self.assertIsNone(parse_manifest('<html>Forbidden</html>', 'https://example.org/a.m3u8'))

    def test_resolve_relative_variant_without_copying_master_query(self):
        parsed = parse_manifest('\ufeff#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\n../720/index.m3u8?sig=child\n', 'https://example.org/hls/master.m3u8?sig=master')
        self.assertEqual(parsed['variants'], ['https://example.org/720/index.m3u8?sig=child'])
        self.assertEqual(parsed['kind'], 'master')

    def test_drm_and_regular_encryption_are_distinct(self):
        drm = parse_manifest('#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,KEYFORMAT="com.apple.streamingkeydelivery"\n', 'https://example.org/a')
        aes = parse_manifest('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key"\n#EXTINF:4,\n1.ts\n', 'https://example.org/b')
        self.assertTrue(drm['drm_indicated'])
        self.assertTrue(aes['encryption_indicated'])
        self.assertFalse(aes['drm_indicated'])


if __name__ == '__main__':
    unittest.main()
