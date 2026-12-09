package com.yqxyy.medialab;
import org.junit.Test;
import java.util.Arrays;
import java.util.Collections;
import static org.junit.Assert.*;
public class CandidatePolicyTest {
    @Test public void durationAndVideoRequired(){
        assertTrue(CandidatePolicy.matches(6491000,6480000,true));
        assertFalse(CandidatePolicy.matches(30000,6480000,true));
        assertFalse(CandidatePolicy.matches(6480000,6480000,false));
        assertFalse(CandidatePolicy.matches(-1,6480000,true));
        assertFalse(CandidatePolicy.matches(6480000,0,true));
    }
    @Test public void neverGuessAmongAmbiguousOrIncomplete(){
        assertEquals("a",CandidatePolicy.unique(Collections.singletonList("a"),false));
        assertNull(CandidatePolicy.unique(Arrays.asList("a","b"),false));
        assertNull(CandidatePolicy.unique(Collections.singletonList("a"),true));
        assertNull(CandidatePolicy.unique(Collections.emptyList(),false));
    }
}
