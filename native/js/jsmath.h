// JavaScript's Math as V8 computes it, to the last bit (jsmath.cpp says why, and how it has to be compiled).
#pragma once
#include <cstdint>

// (two libraries in one program may each bring this along, and not the same version of it: their names are kept apart)
#ifndef JS_ABI
#define JS_ABI flex
#endif
#define JS_BEGIN namespace js { inline namespace JS_ABI {
#define JS_END } }

JS_BEGIN
double sin(double x);
double cos(double x);
double tan(double x);
double asin(double x);
double acos(double x);
double atan(double x);
double atan2(double y, double x);
double exp(double x);
double log(double x);
double log2(double x);
double cbrt(double x);
double tanh(double x);
double pow(double x, double y);
double hypot(const double* v, int n);
inline double hypot(double a, double b) { const double v[2] = {a, b}; return hypot(v, 2); }
inline double hypot(double a, double b, double c) { const double v[3] = {a, b, c}; return hypot(v, 3); }
JS_END
