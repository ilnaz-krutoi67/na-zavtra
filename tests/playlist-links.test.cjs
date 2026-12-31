'use strict';
// All URLs are synthetic syntax fixtures. This test never opens or resolves one.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=path.join(__dirname,'../app/src/main/assets/playlist-links.js');
const {parse}=require(source);
const id='TestID0123456789ABCDEF';
const uuid='00000000-0000-0000-0000-000000000001';
const sp='https://open.spotify.com/playlist/'+id;
const ya='https://music.yandex.ru';
const sc='https://soundcloud.com/test-fixture/sets/not-a-real-list';
const sh='https://on.soundcloud.com/TestOnly123';
const good=[
 [sp,'spotify',sp,'spotify:'+id,false],
 [' '+sp+'/ ','spotify',sp,'spotify:'+id,false],
 ['HTTPS://OPEN.SPOTIFY.COM/intl-fr/playlist/'+id+'?utm_source=copy','spotify',sp,'spotify:'+id,false],
 ['spotify:playlist:'+id,'spotify',sp,'spotify:'+id,false],
 [sp+'?si=TestOnly&pt=ShareToken&utm_medium=share','spotify',sp+'?pt=ShareToken&si=TestOnly','spotify:'+id,false],
 [sp+'?si=OtherToken','spotify',sp+'?si=OtherToken','spotify:'+id,false],
 [ya+'/users/test-fixture/playlists/1000','yandex',ya+'/users/test-fixture/playlists/1000','yandex:test-fixture.1000',false],
 [ya+'/users/Test.Fixture/playlists/001000?utm_source=copy','yandex',ya+'/users/Test.Fixture/playlists/001000','yandex:test.fixture.1000',false],
 [ya+'/playlists/test.fixture.1000','yandex',ya+'/playlists/test.fixture.1000','yandex:test.fixture.1000',false],
 [ya+'/playlists/'+uuid,'yandex',ya+'/playlists/'+uuid,'yandex:'+uuid,false],
 [ya+'/playlists/lk.'+uuid+'?utm_medium=copy&from=share','yandex',ya+'/playlists/lk.'+uuid,'yandex:lk.'+uuid,false],
 [ya+'/playlists/ch.'+uuid,'yandex',ya+'/playlists/ch.'+uuid,'yandex:ch.'+uuid,false],
 [ya+'/users/test-fixture/playlists/'+uuid,'yandex',ya+'/users/test-fixture/playlists/'+uuid,'yandex:'+uuid,false],
 ['https://music.yandex.kz/playlists/'+uuid,'yandex','https://music.yandex.kz/playlists/'+uuid,'yandex:'+uuid,false],
 [sc,'soundcloud',sc,'soundcloud:/test-fixture/sets/not-a-real-list',false],
 ['https://m.soundcloud.com/test-fixture/sets/not-a-real-list/?utm_source=clipboard&si=TestOnly','soundcloud',sc,'soundcloud:/test-fixture/sets/not-a-real-list',false],
 [sc+'/s-TestPrivate?utm_source=copy','soundcloud',sc+'/s-TestPrivate','soundcloud:/test-fixture/sets/not-a-real-list',false],
 [sc+'?secret_token=s-TestPrivate&utm_campaign=copy','soundcloud',sc+'?secret_token=s-TestPrivate','soundcloud:/test-fixture/sets/not-a-real-list',false],
 [sh+'?utm_source=copy','soundcloud',sh,'soundcloud:short:/TestOnly123',true]
];
const bad=[
 '',null,0,{},[], 'javascript:alert(1)','data:text/html,test','file:///c:/foo','intent://open.spotify.com/playlist/'+id,
 'spotify:track:'+id,'spotify:playlist:', 'spotify:playlist:'+id+'?si=token', 'http://open.spotify.com/playlist/'+id,
 '//open.spotify.com/playlist/'+id,'https:/open.spotify.com/playlist/'+id,'https:///open.spotify.com/playlist/'+id,
 sp.replace('open.spotify.com','open.spotify.com.evil.example'),
 sp.replace('open.spotify.com','evil.example@open.spotify.com'),
 sp.replace('open.spotify.com','open.spotify.com@evil.example'),
 sp.replace('open.spotify.com','open.spotify.com:443'),
 sp.replace('open.spotify.com','open.spotify.com.'),
 sp.replace('open.spotify.com','open.spotifу.com'), // Cyrillic у
 sp.replace('open.spotify.com','open%2espotify.com'),
 sp.replace('open.spotify.com','open.spotify.com\\@evil.example'),
 sp.replace('/playlist/','/../playlist/'),
 sp.replace('/playlist/','/x/%2e%2e/playlist/'),
 sp.replace('/playlist/','/%70laylist/'),
 sp.replace('/playlist/','//playlist/'),
 sp.replace('/playlist/','/track/'),
 sp.replace('/playlist/','/embed/playlist/'),
 sp.replace('/playlist/','/album/'),
 sp.replace('/playlist/','/intl-en/track/'),
 sp+'x',sp+'/track/x',sp+'#evil',sp+'\n',sp+'\t',sp+'\u0000',sp+'\u202e',sp+'\u00a0',
 sp+'?url=https://evil.example',sp+'?redirect=https%3a%2f%2fevil.example',
 sp+'?next=https%3a%2f%2fevil.example',sp+'?si=a&si=b',sp+'?pt=%2f%2f',sp+'?si=a%0A',sp+'?utm_source=%0d',
 sp+'?utm_source=x&',sp+'?utm_source=%',sp+'?si=a=b',sp+'?SI=x',sp+'?'+('x'.repeat(3000)),
 ya+'/album/1000',ya+'/users/test-fixture/playlists',ya+'/playlists/not-uuid',ya+'/playlists/'+uuid+'/track/12',
 ya+'/users/../playlists/1000',ya+'/users/test-fixture/playlists/-1',ya+'/users/test-fixture/playlists/9999999999999999',
 ya.replace('.ru','.example')+'/playlists/'+uuid,ya.replace('music.','evil.music.')+'/playlists/'+uuid,
 ya+'/playlists/'+uuid+'?url=https://evil.example',
 sc.replace('/sets/','/tracks/'),sc.replace('/sets/','/'),sc+'/extra',sc+'/s-x',sc+'/s-TestA?secret_token=s-TestB',
 sc+'?secret_token=https%3A%2F%2Fevil.example',sc+'?secret_token=s-TestA&secret_token=s-TestB',
 sc+'?redirect=https://evil.example',sc.replace('soundcloud.com','soundcloud.com.evil.example'),
 sh+'/more',sh+'?next=https://evil.example',sh+'?secret_token=s-TestOnly',
 sh.replace('on.soundcloud.com','soundcloud.app.goo.gl'),sh.replace('on.soundcloud.com','tinyurl.com')
];
let fixtures=[];
const nativeLine=(raw,x)=>fixtures.push([Buffer.from(raw,'utf8').toString('base64'),x?.provider||'-',x?.key||'-',x?.short?'1':'0'].join('\t'));
for(const [raw,provider,url,key,short] of good){
 const x=parse(raw);assert.deepEqual(x,{provider,url,key,short});
 assert.equal(Object.isFrozen(x),true);
 assert.deepEqual(parse(x.url),x,'canonical parse is idempotent');
 nativeLine(x.url,x);
}
for(const raw of bad){
 assert.equal(parse(raw),null,'reject syntax fixture');if(typeof raw==='string')nativeLine(raw,null);
}
// Java receives only canonical serialized URLs, and independently fails closed on
// inputs bypassing JS. These raw noncanonical forms are intentionally rejected there.
for(const raw of ['spotify:playlist:'+id,sp+'?utm_source=copy',sp+'?si=xyz&pt=abc',sp+'?si=abc&si=xyz',sp+'?',sp+'/', ' '+sp,sp.replace('https','HTTPS'),sc.replace('soundcloud.com','m.soundcloud.com'),sh+'?utm_source=copy'])
 nativeLine(raw,null);

const yt='https://music.youtube.com/playlist?list=PLabcdefghij1234';
const parsedYT=parse(yt+'&si=test');
assert.equal(parsedYT.url,yt);nativeLine(yt,parsedYT);
for(const invalid of [yt+'&next=evil',yt.replace('music.youtube.com','music.youtube.com.fake'),yt+'&list=other']) {
 assert.equal(parse(invalid),null);nativeLine(invalid,null);
}
const code=fs.readFileSync(source,'utf8');
let opened=[];const win={navigator:{userActivation:{isActive:false}},open(...args){opened.push(args);return null;}};
const sandbox={window:win};vm.runInNewContext(code,sandbox);
assert.equal(opened.length,0,'no automatic navigation when script loads');
assert.equal(win.PlaylistLinks.open(sp),false,'cannot launch without user activation');
assert.equal(opened.length,0);
const players=[];
win.nzPlaylistPlayer=src=>{players.push(src);return true;};
win.navigator.userActivation.isActive=true;
assert.equal(win.PlaylistLinks.open('https://evil.example/playlist/'+id),false);
assert.equal(win.PlaylistLinks.open('spotify:playlist:'+id),true);
assert.equal(win.PlaylistLinks.open(ya+'/users/test/playlists/42'),true);
assert.equal(win.PlaylistLinks.open(sc),true);
assert.equal(win.PlaylistLinks.open(sh),false);
assert.deepEqual(players,['https://open.spotify.com/embed/playlist/'+id,'https://music.yandex.ru/iframe/playlist/test.42','https://w.soundcloud.com/player/?url='+encodeURIComponent(sc)]);
assert.equal(win.PlaylistLinks.open(yt),true);
assert.equal(players.at(-1),'https://www.youtube.com/embed?listType=playlist&list=PLabcdefghij1234');
assert.deepEqual(opened,[],'no external browser');
opened=[];let nativeCalls=[];
win.DiaryBridge={openPlaylist(url){nativeCalls.push(url);return true;}};
assert.equal(win.PlaylistLinks.open(sc+'/s-TestPrivate?utm_source=copy'),true);
assert.deepEqual(nativeCalls,[sc+'/s-TestPrivate']);assert.equal(opened.length,0,'no browser fallback in Android');
assert.equal(win.PlaylistLinks.open('file:///etc/hosts'),false);assert.equal(nativeCalls.length,1);
win.DiaryBridge={openPlaylist(){return false;}};
assert.equal(win.PlaylistLinks.open(sp),false);assert.equal(opened.length,0);
win.DiaryBridge={};assert.equal(win.PlaylistLinks.open(sp),false,'old native bridge fails closed');
delete win.DiaryBridge;delete win.nzPlaylistPlayer;win.open=()=>{throw Error('synthetic blocked popup');};assert.equal(win.PlaylistLinks.open(sp),false);
if(process.argv.includes('--native-fixtures'))process.stdout.write(fixtures.join('\n')+'\n');
else console.log('Playlist link fixtures: '+good.length+' accepted, '+bad.length+' rejected; browser/native routing and user-gesture guard pass.');
