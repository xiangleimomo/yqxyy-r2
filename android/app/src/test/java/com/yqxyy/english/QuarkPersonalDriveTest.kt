package com.yqxyy.english
import org.junit.Assert.*
import org.junit.Test
class QuarkPersonalDriveTest {
    private val target=QuarkPersonalDrive.Target("tmdb-129",129,"千与千寻","Spirited Away")
    @Test fun idMatching() {
        assertEquals(100,QuarkPersonalDrive.score(target,"千与千寻 [tmdb-129] English 1080p.mkv"))
        assertEquals(0,QuarkPersonalDrive.score(target,"千与千寻 [tmdb-1290].mp4"))
        assertEquals(0,QuarkPersonalDrive.score(target,"Spirited Away [tmdb-129] [tmdb-456].mp4"))
    }
    @Test fun titleMatching() {
        assertEquals(80,QuarkPersonalDrive.score(target,"千与千寻.mp4"))
        assertEquals(80,QuarkPersonalDrive.score(target,"Spirited Away.mp4"))
        assertEquals(50,QuarkPersonalDrive.score(target,"Spirited Away (2001) English.mkv"))
        assertEquals(0,QuarkPersonalDrive.score(target,"Spirited Away trailer.mp4"))
        assertEquals(0,QuarkPersonalDrive.score(target,"千与千寻.srt"))
        assertEquals(0,QuarkPersonalDrive.score(target,"Totoro.mp4"))
    }
}
