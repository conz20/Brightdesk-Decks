'use strict';
const normaliseGitUrl = value => value.replace(/^git\+ssh:\/\/git@github\.com\//, 'git+https://github.com/');

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'));
const rev='2eaf9bc9426aa8e2b3763dc0c75b97f9b1076c84',dependency=`git+https://github.com/conz20/Brightdesk-Voice.git#${rev}`;
test('Decks pins the immutable shared Voice revision',()=>{assert.equal(normaliseGitUrl(pkg.dependencies['@brightdesk/voice']), dependency);assert.equal(normaliseGitUrl(lock.packages[''].dependencies['@brightdesk/voice']), dependency);assert.equal(normaliseGitUrl(lock.packages['node_modules/@brightdesk/voice'].resolved), dependency);});
test('Electron main owns and disposes the local voice manager',()=>{const s=read('src/main.js');assert.match(s,/require\('@brightdesk\/voice\/electron\/voice-manager'\)/);assert.match(s,/createVoiceManagerHost\(/);assert.match(s,/getMainWindow:\s*\(\)\s*=>\s*mainWindow/);assert.match(s,/voiceManagerHost\?\.dispose\(\)/);});
test('preload exposes the isolated manager launcher',()=>assert.match(read('src/preload.js'),/openVoiceConversion:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('brightdesk:voice-conversion:open-manager'\)/));
test('Decks sidebar opens the shared manager',()=>{assert.match(read('src/index.html'),/id="manage-voice-conversion"/);assert.match(read('src/index.html'),/Voice conversion/);assert.match(read('src/app.js'),/window\.brightdesk\.openVoiceConversion\(\)/);});
test('installer preserves the Decks native module and packages RVC runtime',()=>{const c=read('electron-builder.app.config.js');assert.match(c,/asarUnpack: \['src\/native\/deckcraft\/index.node'\]/);assert.match(c,/prepareNativeHost\(/);assert.match(c,/release\/voice-native-host/);});
test('licence inventory records runtime source licences',()=>{const c=read('scripts/verify-licenses.js');assert.match(c,/requiredVoiceDependency/);assert.match(c,/BUNDLED_VOICE_NOTICE_LINES/);assert.match(c,/source-voice permission/);});
