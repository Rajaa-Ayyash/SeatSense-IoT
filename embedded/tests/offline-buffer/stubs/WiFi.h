#pragma once
#include "Arduino.h"
enum {WIFI_STA=1,WL_CONNECTED=3,WL_DISCONNECTED=6};
struct WiFiClient {
    bool open=false;
    bool connected(){return open;}
    void stop(){open=false;}
};
struct WiFiStub {
    bool online=true;
    void mode(int){}
    void setAutoReconnect(bool){}
    int status(){return online?WL_CONNECTED:WL_DISCONNECTED;}
    void begin(const char*,const char*){}
};
inline WiFiStub WiFi;
