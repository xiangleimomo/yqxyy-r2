package com.yqxyy.tv;
public final class BrowseRulesTest {
  private static void eq(Object a,Object b){if(!a.equals(b))throw new AssertionError(a+" != "+b);}
  public static void main(String[] args){
    eq(BrowseRules.columns(560),4);eq(BrowseRules.columns(690),5);eq(BrowseRules.columns(1000),6);
    for(int i=0;i<=9;i++){eq(BrowseRules.level(i),i);eq(BrowseRules.level(""+i),i);eq(BrowseRules.label(i),"Level "+i);}
    eq(BrowseRules.level(null),-1);eq(BrowseRules.level("null"),-1);
    eq(BrowseRules.level(""),-1);eq(BrowseRules.level(10),-1);eq(BrowseRules.level("2.5"),-1);
    eq(BrowseRules.label(-2),"全部等级");eq(BrowseRules.label(-1),"未分级");
    System.out.println("PASS: TV grid columns and real Little Fox levels, including Level 0 and unknown");
  }
}
