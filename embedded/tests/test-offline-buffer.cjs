'use strict';
// Runs real C++ communication source against host transport/sensor-clock stubs.
// This is not an ESP32 cross-compile. Wokwi compilation is a separate check.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const fixtures=path.join(__dirname,'offline-buffer');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'seatsense-buffer-'));
try {
    fs.cpSync(path.join(fixtures,'stubs'),dir,{recursive:true});
    for(const file of ['MqttCommunication.cpp','MqttCommunication.h'])
        fs.copyFileSync(path.join(root,'middleware/esp32-communication',file),path.join(dir,file));
    fs.copyFileSync(path.join(fixtures,'test-buffer.cpp'),path.join(dir,'test-buffer.cpp'));
    const exe=path.join(dir,process.platform==='win32'?'buffer-test.exe':'buffer-test');
    const build=spawnSync(process.env.CXX||'g++',['-std=c++17','-Wall','-Wextra','-Werror','-I',dir,
        path.join(dir,'MqttCommunication.cpp'),path.join(dir,'test-buffer.cpp'),'-o',exe],{stdio:'inherit'});
    if(build.error)throw build.error;
    if(build.status!==0)throw Error('Host compilation failed');
    const run=spawnSync(exe,[],{stdio:'inherit'});
    if(run.error)throw run.error;
    if(run.status!==0)throw Error('Host buffer tests failed');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
