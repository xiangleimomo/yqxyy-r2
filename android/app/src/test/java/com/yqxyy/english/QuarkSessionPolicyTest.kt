package com.yqxyy.english
import org.junit.Test
import org.junit.Assert.*
class QuarkSessionPolicyTest {
    @Test fun sessionScope() {
        val a=QuarkSessionPolicy.fingerprint("salt-a","demo=a; test=b")
        assertEquals(a,QuarkSessionPolicy.fingerprint("salt-a","test=b; demo=a"))
        assertNotEquals(a,QuarkSessionPolicy.fingerprint("salt-a","demo=c; test=b"))
        assertNotEquals(a,QuarkSessionPolicy.fingerprint("salt-b","demo=a; test=b"))
        assertNull(QuarkSessionPolicy.fingerprint("salt-a"," ; "))
        assertEquals(64,a?.length)
    }
    @Test fun folderScopedCache() {
        assertTrue(QuarkSessionPolicy.cacheFresh("a","a",1000,300999))
        assertFalse(QuarkSessionPolicy.cacheFresh("a","a",1000,301000))
        assertFalse(QuarkSessionPolicy.cacheFresh("a","b",1000,2000))
        assertFalse(QuarkSessionPolicy.cacheFresh("a","a",2000,1000))
        assertFalse(QuarkSessionPolicy.cacheFresh("a","a",0,1000))
    }
    @Test fun validFileIds() {
        assertTrue(QuarkSessionPolicy.validId("fid-123_A"))
        assertFalse(QuarkSessionPolicy.validId("../other"))
        assertFalse(QuarkSessionPolicy.validId(""))
        assertFalse(QuarkSessionPolicy.validId(null))
    }
}
