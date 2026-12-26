#pragma once
#include <cstdint>
#include <cstddef>
#include <cstdio>
inline uint64_t fakeNow=0;
inline uint32_t millis(){return static_cast<uint32_t>(fakeNow);}
struct SerialStub {
    void println(const char*){}
    template<class... A> void printf(const char*, A...){}
};
inline SerialStub Serial;
