package ru.nazavtra.study;
import java.util.Arrays;
public final class MovieRangeTest{
 static void check(String q,long[] want){if(!Arrays.equals(want,LocalMovie.range(q,9)))throw new AssertionError(q);}
 public static void main(String[] args){check(null,new long[]{0,8});check("bytes=2-",new long[]{2,8});check("bytes=-3",new long[]{6,8});check("bytes=2-4",new long[]{2,4});check("bytes=-0",null);check("bytes=9-",null);check("bytes=5-2",null);check("bytes=1-2,4-5",null);System.out.println("PASS: native media range parsing.");}
}
