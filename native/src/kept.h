// What each thread keeps for itself: `static thread_local Kept<T> mine; mine().…`
#pragma once

namespace flexitect::in {
#ifdef __MINGW32__
/**
 * MinGW's GCC runs the destructors of a thread's objects after it has given their memory back, and the heap breaks
 * now and then when a thread ends (13.2, seen in 61 of 400 runs of a program with nothing else in it). So here the
 * object is made when it is first asked for and never destroyed: a thread that ends leaves it behind.
 */
template <class T> struct Kept {
  T* it = nullptr;
  T& operator()() { if (!it) it = new T(); return *it; }
};
#else
template <class T> struct Kept {
  T it;
  T& operator()() { return it; }
};
#endif
}  // namespace flexitect::in
