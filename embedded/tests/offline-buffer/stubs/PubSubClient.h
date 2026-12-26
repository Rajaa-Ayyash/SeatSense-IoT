#pragma once
#include "WiFi.h"
#include <string>
#include <vector>
#include <functional>
struct Sent {std::string topic, payload;bool retained;};
inline std::vector<Sent> sent;
struct PubSubClient {
    WiFiClient& wifi;
    std::function<void(char*,uint8_t*,unsigned int)> callback;
    inline static PubSubClient* active=nullptr;
    inline static bool allowConnect=true, allowPublish=true, allowSubscribe=true;
    PubSubClient(WiFiClient& c):wifi(c){active=this;}
    void setServer(const char*,uint16_t){}
    void setKeepAlive(uint16_t){}
    void setSocketTimeout(uint16_t){}
    bool setBufferSize(uint16_t){return true;}
    void setCallback(std::function<void(char*,uint8_t*,unsigned int)> cb){callback=cb;}
    bool connected(){return wifi.open;}
    bool connect(const char*,const char*,uint8_t,bool,const char*){return wifi.open=allowConnect;}
    int state(){return -1;}
    bool loop(){return connected();}
    bool subscribe(const char*,uint8_t){return connected() && allowSubscribe;}
    bool publish(const char* topic,const char* payload,bool retained){
        if(!connected()||!allowPublish)return false;
        sent.push_back({topic,payload,retained});return true;
    }
    void inject(std::string topic,std::string payload){
        if(callback)callback(topic.data(),reinterpret_cast<uint8_t*>(payload.data()),payload.size());
    }
};
