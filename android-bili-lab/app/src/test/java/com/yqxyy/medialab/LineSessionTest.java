package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
public class LineSessionTest {
 @Test public void sourceReplacementResetsEpochEvenSameHost(){
  LineSession s=new LineSession();
  assertTrue(s.update("#/movie/a",1,"direct",""));
  long e=s.epoch();
  assertFalse(s.update("#/movie/a",1,"direct",""));
  assertTrue(s.update("#/movie/a",2,"embed","example.org"));
  assertEquals(e+1,s.epoch());
  assertTrue(s.update("#/movie/a",3,"embed","example.org"));
  assertTrue(s.update("#/movie/b",3,"embed","example.org"));
  assertTrue(s.update("#/movies",4,"idle",""));
  assertEquals("",s.host());
 }
 @Test public void validatesWebsiteAndRedactsHost(){
  assertTrue(LineSession.isClassroom("https://yqxxyy.netlify.app/#/movies"));
  assertFalse(LineSession.isClassroom("https://yqxxyy.netlify.app.evil.example/#/movies"));
  assertFalse(LineSession.isClassroom("https://evil.example/yqxxyy.netlify.app"));
  LineSession s=new LineSession();
  s.update("#/movie/a",1,"embed","example.org/path?secret=1");
  assertEquals("",s.host());
  long e=s.epoch();s.reset();assertEquals(e+1,s.epoch());
 }
}
