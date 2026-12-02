package com.yqxyy.tv;

/** Shared catalogue layout rules; Java-only for reliable API-21-safe tests. */
final class BrowseRules {
  static final int ALL_LEVELS=-2, UNKNOWN_LEVEL=-1;
  private BrowseRules(){}
  static int columns(int usableDp){return usableDp>=1000?6:usableDp>=690?5:4;}
  static int level(Object value){
    if(value==null)return UNKNOWN_LEVEL;
    try{
      String raw=value.toString().trim();
      if(!raw.matches("[0-9]{1,2}"))return UNKNOWN_LEVEL;
      int n=Integer.parseInt(raw);return n>=0&&n<=9?n:UNKNOWN_LEVEL;
    }catch(Exception e){return UNKNOWN_LEVEL;}
  }
  static String label(int level){
    return level==ALL_LEVELS?"全部等级":level==UNKNOWN_LEVEL?"未分级":"Level "+level;
  }
}
