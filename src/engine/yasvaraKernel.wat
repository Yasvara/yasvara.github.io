;; ============================================================================
;; Yasvara OS — Hand-Written WebAssembly Text Format (WAT) Micro-Kernel
;; Pure raw WebAssembly (zero Rust std, zero Emscripten, zero JS glue overhead)
;;
;; Linear Memory Layout (6 pages = 384 KiB, shared zero-copy with WebGL2):
;;   0x00000 .. 0x03FFF  (16 KiB) : Spring Bank (512 springs x 32 B)
;;                                   +0  value      (f32)
;;                                   +4  velocity   (f32)
;;                                   +8  target     (f32)
;;                                   +12 stiffness  (f32)
;;                                   +16 damping    (f32)
;;                                   +20 mass       (f32)
;;   0x04000 .. 0x040FF  (256 B)  : Inertial Scroll State
;;                                   +0  y          (f32)
;;                                   +4  targetY    (f32)
;;                                   +8  velocity   (f32)
;;                                   +12 overshoot  (f32)
;;   0x05000 .. 0x08FFF  (16 KiB) : Spatial Hit-Test AABB Table (1024 x 16 B)
;;                                   +0  x (f32), +4 y (f32), +8 w (f32), +12 h (f32)
;;   0x10000 .. 0x47FFF  (224 KiB): Zero-Copy WebGL2 SDF Instance Buffer
;;                                   2048 instances x 28 f32 (112 B) -> gl.bufferSubData
;; ============================================================================
(module
  (memory (export "memory") 6 6)

  ;; --------------------------------------------------------------------------
  ;; step_spring(slot: i32, rawDt: f32, reduced: i32) -> i32 (1=active, 0=idle)
  ;; Sub-stepped damped harmonic oscillator running directly in WASM memory.
  ;; --------------------------------------------------------------------------
  (func (export "step_spring")
    (param $slot i32) (param $rawDt f32) (param $reduced i32) (result i32)
    (local $addr i32)
    (local $val f32)
    (local $vel f32)
    (local $tgt f32)
    (local $k f32)
    (local $d f32)
    (local $m f32)
    (local $dt f32)
    (local $steps i32)
    (local $i i32)
    (local $moved i32)

    ;; addr = slot * 32
    (local.set $addr (i32.shl (local.get $slot) (i32.const 5)))
    (local.set $val (f32.load offset=0 (local.get $addr)))
    (local.set $vel (f32.load offset=4 (local.get $addr)))
    (local.set $tgt (f32.load offset=8 (local.get $addr)))

    ;; prefers-reduced-motion fast snap
    (if (local.get $reduced)
      (then
        (local.set $moved
          (i32.or
            (f32.gt (f32.abs (f32.sub (local.get $val) (local.get $tgt))) (f32.const 0.00001))
            (f32.gt (f32.abs (local.get $vel)) (f32.const 0.00001))))
        (f32.store offset=0 (local.get $addr) (local.get $tgt))
        (f32.store offset=4 (local.get $addr) (f32.const 0.0))
        (return (local.get $moved))))

    ;; Clamp rawDt to [0.0, 0.05]
    (if (f32.le (local.get $rawDt) (f32.const 0.0))
      (then (return (i32.const 0))))
    (if (f32.gt (local.get $rawDt) (f32.const 0.05))
      (then (local.set $rawDt (f32.const 0.05))))

    (local.set $k (f32.load offset=12 (local.get $addr)))
    (local.set $d (f32.load offset=16 (local.get $addr)))
    (local.set $m (f32.load offset=20 (local.get $addr)))

    ;; Adaptive sub-stepping when frame dt > 12 ms
    (if (f32.gt (local.get $rawDt) (f32.const 0.012))
      (then
        (local.set $steps
          (i32.trunc_f32_s (f32.ceil (f32.div (local.get $rawDt) (f32.const 0.008))))))
      (else
        (local.set $steps (i32.const 1))))

    (local.set $dt (f32.div (local.get $rawDt) (f32.convert_i32_s (local.get $steps))))

    (loop $sub
      (local.set $vel
        (f32.add
          (local.get $vel)
          (f32.mul
            (f32.div
              (f32.sub
                (f32.mul (f32.neg (local.get $k)) (f32.sub (local.get $val) (local.get $tgt)))
                (f32.mul (local.get $d) (local.get $vel)))
              (local.get $m))
            (local.get $dt))))
      (local.set $val (f32.add (local.get $val) (f32.mul (local.get $vel) (local.get $dt))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $sub (i32.lt_s (local.get $i) (local.get $steps))))

    ;; Settle threshold: |val - tgt| < 0.0008 && |vel| < 0.002
    (if (i32.and
          (f32.lt (f32.abs (f32.sub (local.get $val) (local.get $tgt))) (f32.const 0.0008))
          (f32.lt (f32.abs (local.get $vel)) (f32.const 0.002)))
      (then
        (f32.store offset=0 (local.get $addr) (local.get $tgt))
        (f32.store offset=4 (local.get $addr) (f32.const 0.0))
        (return (i32.const 0))))

    (f32.store offset=0 (local.get $addr) (local.get $val))
    (f32.store offset=4 (local.get $addr) (local.get $vel))
    (i32.const 1))

  ;; --------------------------------------------------------------------------
  ;; step_scroll(rawDt: f32, stiffness: f32, reduced: i32) -> i32 (1=active)
  ;; Pure WAT exponential-decay inertial scroll & rubber-band overscroll solver.
  ;; --------------------------------------------------------------------------
  (func (export "step_scroll")
    (param $rawDt f32) (param $stiffness f32) (param $reduced i32) (result i32)
    (local $y f32)
    (local $tgt f32)
    (local $vel f32)
    (local $over f32)
    (local $dt f32)
    (local $x f32)
    (local $expNeg f32)
    (local $diff f32)
    (local $prev f32)
    (local $active i32)

    (local.set $y (f32.load offset=0 (i32.const 16384)))
    (local.set $tgt (f32.load offset=4 (i32.const 16384)))
    (local.set $over (f32.load offset=12 (i32.const 16384)))

    (if (local.get $reduced)
      (then
        (local.set $active
          (i32.or
            (f32.gt (f32.abs (f32.sub (local.get $y) (local.get $tgt))) (f32.const 0.5))
            (f32.gt (f32.abs (local.get $over)) (f32.const 0.5))))
        (f32.store offset=0 (i32.const 16384) (local.get $tgt))
        (f32.store offset=8 (i32.const 16384) (f32.const 0.0))
        (f32.store offset=12 (i32.const 16384) (f32.const 0.0))
        (return (local.get $active))))

    ;; dt = clamp(rawDt, 0.001, 0.05)
    (local.set $dt (local.get $rawDt))
    (if (f32.lt (local.get $dt) (f32.const 0.001))
      (then (local.set $dt (f32.const 0.001))))
    (if (f32.gt (local.get $dt) (f32.const 0.05))
      (then (local.set $dt (f32.const 0.05))))

    ;; exp(-k*dt) ~= 1 / (1 + x + 0.5*x^2 + (1/6)*x^3)
    (local.set $x (f32.mul (local.get $stiffness) (local.get $dt)))
    (local.set $expNeg
      (f32.div
        (f32.const 1.0)
        (f32.add
          (f32.add (f32.const 1.0) (local.get $x))
          (f32.add
            (f32.mul (f32.const 0.5) (f32.mul (local.get $x) (local.get $x)))
            (f32.mul (f32.const 0.16666667) (f32.mul (local.get $x) (f32.mul (local.get $x) (local.get $x))))))))

    (local.set $diff (f32.sub (local.get $tgt) (local.get $y)))
    (if (f32.gt (f32.abs (local.get $diff)) (f32.const 0.25))
      (then
        (local.set $prev (local.get $y))
        (local.set $y (f32.add (local.get $y) (f32.mul (local.get $diff) (f32.sub (f32.const 1.0) (local.get $expNeg)))))
        (local.set $vel (f32.div (f32.sub (local.get $y) (local.get $prev)) (local.get $dt)))
        (local.set $active (i32.const 1)))
      (else
        (local.set $y (local.get $tgt))
        (local.set $vel (f32.const 0.0))))

    ;; Overshoot spring decay exp(-14 * dt)
    (if (f32.gt (f32.abs (local.get $over)) (f32.const 0.2))
      (then
        (local.set $x (f32.mul (f32.const 14.0) (local.get $dt)))
        (local.set $expNeg
          (f32.div
            (f32.const 1.0)
            (f32.add
              (f32.add (f32.const 1.0) (local.get $x))
              (f32.add
                (f32.mul (f32.const 0.5) (f32.mul (local.get $x) (local.get $x)))
                (f32.mul (f32.const 0.16666667) (f32.mul (local.get $x) (f32.mul (local.get $x) (local.get $x))))))))
        (local.set $over (f32.mul (local.get $over) (local.get $expNeg)))
        (local.set $active (i32.const 1)))
      (else
        (local.set $over (f32.const 0.0))))

    (f32.store offset=0 (i32.const 16384) (local.get $y))
    (f32.store offset=8 (i32.const 16384) (local.get $vel))
    (f32.store offset=12 (i32.const 16384) (local.get $over))
    (local.get $active))

  ;; --------------------------------------------------------------------------
  ;; hit_test(px: f32, py: f32, count: i32) -> i32 (matched index or -1)
  ;; Reverse-order spatial AABB hit-tester over 0x5000 table.
  ;; --------------------------------------------------------------------------
  (func (export "hit_test")
    (param $px f32) (param $py f32) (param $count i32) (result i32)
    (local $i i32)
    (local $addr i32)
    (local $rx f32)
    (local $ry f32)

    (local.set $i (i32.sub (local.get $count) (i32.const 1)))
    (block $done
      (loop $scan
        (br_if $done (i32.lt_s (local.get $i) (i32.const 0)))
        (local.set $addr (i32.add (i32.const 20480) (i32.shl (local.get $i) (i32.const 4))))
        (local.set $rx (f32.load offset=0 (local.get $addr)))
        (local.set $ry (f32.load offset=4 (local.get $addr)))
        (if (i32.and
              (i32.and
                (f32.ge (local.get $px) (local.get $rx))
                (f32.le (local.get $px) (f32.add (local.get $rx) (f32.load offset=8 (local.get $addr)))))
              (i32.and
                (f32.ge (local.get $py) (local.get $ry))
                (f32.le (local.get $py) (f32.add (local.get $ry) (f32.load offset=12 (local.get $addr))))))
          (then (return (local.get $i))))
        (local.set $i (i32.sub (local.get $i) (i32.const 1)))
        (br $scan)))
    (i32.const -1))

  ;; --------------------------------------------------------------------------
  ;; saring_hash32(a: i32, b: i32, seed: i32) -> i32 (XOR-8 fingerprint byte)
  ;; Lock-free 32-bit avalanche mixer mirroring Yasvara Saring XOR-8 sieve.
  ;; --------------------------------------------------------------------------
  (func (export "saring_hash32")
    (param $a i32) (param $b i32) (param $seed i32) (result i32)
    (local $h i32)
    (local.set $h (i32.xor (local.get $a) (local.get $seed)))
    (local.set $h (i32.mul (i32.xor (local.get $h) (i32.shr_u (local.get $h) (i32.const 16))) (i32.const 2146121005)))
    (local.set $h (i32.mul (i32.xor (i32.xor (local.get $h) (local.get $b)) (i32.shr_u (local.get $h) (i32.const 15))) (i32.const -2073254261)))
    (i32.and (i32.xor (local.get $h) (i32.shr_u (local.get $h) (i32.const 16))) (i32.const 255)))
)
