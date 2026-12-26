#include "MqttCommunication.h"
#include <cassert>
#include <iostream>
#include <algorithm>
using namespace SeatSense;
const std::string bufferTopic="test/seat/devices/ESP32-01/buffered";
const std::string ackTopic="test/seat/devices/ESP32-01/buffer-ack";
const std::string liveTopic="test/seat/seats/S1/status";
bool has(const std::string& text,const std::string& part){return text.find(part)!=std::string::npos;}
std::vector<Sent> matching(const std::string& topic){
    std::vector<Sent> found;
    for(const auto& m:sent)if(m.topic==topic)found.push_back(m);
    return found;
}
std::string ackFor(const Sent& m){
    const auto start=m.payload.find("\"bootId\":\"")+10;
    const auto p=m.payload.find("\"seq\":")+6;
    return m.payload.substr(start,16)+":"+m.payload.substr(p,m.payload.find(',',p)-p);
}
void ack(const Sent& m){PubSubClient::active->inject(ackTopic,ackFor(m));}
void reset(){fakeNow=0;sent.clear();WiFi.online=true;PubSubClient::allowConnect=true;PubSubClient::allowPublish=true;PubSubClient::allowSubscribe=true;}
void at(uint64_t t,MqttCommunication& c){fakeNow=t;c.update();}
int main(){
    {
        reset();MqttCommunication c(1);c.begin();c.update();
        c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();
        assert(matching(liveTopic).size()==1);
        auto first=matching(bufferTopic).back();
        assert(has(first.payload,"\"seq\":1") && !first.retained);
        assert(first.payload.size()+first.topic.size()+8<512);
        PubSubClient::active->inject(ackTopic,"bad");
        at(2999,c);assert(matching(bufferTopic).size()==1);
        at(3000,c);assert(matching(bufferTopic).size()==2);
        assert(ackFor(first)==ackFor(matching(bufferTopic).back()));
        ack(first);
        c.setSeatStatus(1,SeatStatus::OCCUPIED);at(3300,c);
        auto second=matching(bufferTopic).back();assert(has(second.payload,"\"seq\":2"));
        ack(first); // stale ACK must not remove the next head
        at(6300,c);assert(ackFor(second)==ackFor(matching(bufferTopic).back()));
        ack(second);
        std::cout<<"PASS: live/archival separation, retry, stale and wrong ACK handling\n";
    }
    {
        reset();MqttCommunication c(1);c.begin();c.update();
        c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();ack(matching(bufferTopic).back());
        fakeNow=1000;c.setDemoMqttPaused(true);
        fakeNow=2000;c.setSeatStatus(1,SeatStatus::OCCUPIED);c.update();
        fakeNow=4000;c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();
        assert(matching(liveTopic).size()==1 && matching(bufferTopic).size()==1);
        fakeNow=5000;c.setDemoMqttPaused(false);c.update();
        auto old=matching(bufferTopic).back();
        assert(has(old.payload,"\"state\":\"OCCUPIED\"") && has(old.payload,"\"capturedUptimeMs\":2000"));
        assert(has(old.payload,"\"offlineAtCapture\":true"));
        assert(has(matching(liveTopic).back().payload,"\"status\":\"AVAILABLE\""));
        ack(old);at(5300,c);
        auto next=matching(bufferTopic).back();assert(has(next.payload,"\"capturedUptimeMs\":4000"));
        assert(has(next.payload,"\"state\":\"AVAILABLE\""));
        ack(next);
        std::cout<<"PASS: offline changes, age, FIFO replay, fresh live seat on recovery\n";
    }
    {
        reset();MqttCommunication c(1);c.begin();c.setDemoMqttPaused(true);
        for(uint64_t t=0;t<=10000;t+=1000){
            fakeNow=t;c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();
        }
        at(15000,c); // no fresh readings -> INVALID_READING even offline
        fakeNow=16000;c.setDemoMqttPaused(false);c.update();
        auto first=matching(bufferTopic).back();assert(has(first.payload,"\"capturedUptimeMs\":0"));ack(first);
        at(16300,c);auto periodic=matching(bufferTopic).back();
        assert(has(periodic.payload,"\"capturedUptimeMs\":10000"));ack(periodic);
        at(16600,c);auto fault=matching(bufferTopic).back();
        assert(has(fault.payload,"\"state\":\"INVALID_READING\""));
        assert(has(fault.payload,"\"capturedUptimeMs\":15000"));
        assert(has(matching(liveTopic).back().payload,"\"error\":\"INVALID_READING\""));
        std::cout<<"PASS: periodic offline samples and stale sensor handling\n";
    }
    {
        reset();MqttCommunication c(1);c.begin();c.setDemoMqttPaused(true);
        for(unsigned i=0;i<132;++i){
            fakeNow=i*10;c.setSeatStatus(1,i%2?SeatStatus::OCCUPIED:SeatStatus::AVAILABLE);c.update();
        }
        fakeNow=2000;c.setDemoMqttPaused(false);c.update();
        auto first=matching(bufferTopic).back();
        assert(has(first.payload,"\"seq\":1,")&&has(first.payload,"\"droppedTotal\":4"));
        for(unsigned seq=1;seq<=128;++seq){
            auto last=matching(bufferTopic).back();
            assert(has(last.payload,"\"seq\":"+std::to_string(seq)+","));
            ack(last);
            fakeNow+=250;
            c.setSeatStatus(1,SeatStatus::OCCUPIED); // keep sensor fresh
            c.update();
        }
        std::cout<<"PASS: bounded FIFO preserves unacknowledged head and reports overflow\n";
    }
    {
        reset();MqttCommunication c(1);c.begin();c.update();
        PubSubClient::allowPublish=false;c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();
        assert(matching(bufferTopic).empty());
        PubSubClient::allowPublish=true;at(3000,c);
        assert(matching(bufferTopic).size()==1);
        auto first=matching(bufferTopic).back();
        c.setDemoMqttPaused(true);at(3500,c);c.setDemoMqttPaused(false);at(6000,c);
        assert(ackFor(first)==ackFor(matching(bufferTopic).back()));
        std::cout<<"PASS: publish failure and reconnect preserve pending observation\n";
    }
    {
        reset();MqttCommunication c(1);c.begin();PubSubClient::allowSubscribe=false;c.update();
        c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();
        assert(matching(liveTopic).size()==1 && matching(bufferTopic).empty());
        PubSubClient::allowSubscribe=true;fakeNow=5000;c.setSeatStatus(1,SeatStatus::AVAILABLE);c.update();
        assert(matching(bufferTopic).size()==1);
        std::cout<<"PASS: failed archive subscription never blocks original live publishing\n";
    }
}
