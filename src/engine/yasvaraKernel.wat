;; ============================================================================
;; Yasvara OS — Hand-Written WebAssembly Text Format (WAT) + SIMD 128-bit Kernel
;; Pure raw WebAssembly (zero Rust std, zero Emscripten, zero JS glue overhead)
;;
;; Linear Memory Layout (6 pages = 384 KiB, shared zero-copy with WebGL2):
;;   0x00000 .. 0x03FFF  (16 KiB) : Scalar Spring Bank (512 springs x 32 B)
;;   0x04000 .. 0x040FF  (256 B)  : Inertial Scroll State
;;   0x05000 .. 0x08FFF  (16 KiB) : Scalar Spatial Hit-Test AABB Table
;;   0x09000 .. 0x0BFFF  (12 KiB) : SIMD 4-Wide Spring SoA Bank (64 groups x 96 B)
;;                                   +0  val[4] (v128) | +16 vel[4] (v128)
;;                                   +32 tgt[4] (v128) | +48 k[4]   (v128)
;;                                   +64 d[4]   (v128) | +80 m[4]   (v128)
;;   0x0C000 .. 0x0DFFF  (8 KiB)  : SIMD 4-Wide AABB Hit-Test SoA Bank (128 groups x 64 B)
;;                                   +0  x0[4] | +16 y0[4] | +32 x1[4] | +48 y1[4]
;;   0x0E000 .. 0x0E0FF  (256 B)  : SIMD 4-Wide Oklab -> Linear RGB Scratch
;;                                   +0 L[4], +16 a[4], +32 b[4] -> +48 R[4], +64 G[4], +80 B[4]
;;   0x10000 .. 0x47FFF  (224 KiB): Zero-Copy WebGL2 SDF Instance Buffer (2048 x 28 f32)
;; ============================================================================
(module
  (memory (export "memory") 6 6)

  ;; Scalar exports: step_spring, step_scroll, hit_test, saring_hash32
  ;; (See scalar definitions encoded alongside SIMD in src/engine/wasmKernel.ts)

  ;; --------------------------------------------------------------------------
  ;; step_springs_simd4(groupCount: i32, rawDt: f32) -> i32 (1=any active)
  ;; Integrates 4 harmonic springs simultaneously per CPU SIMD v128 instruction.
  ;; --------------------------------------------------------------------------
  (func (export "step_springs_simd4")
    (param $groups i32) (param $rawDt f32) (result i32)
    (local $g i32) (local $addr i32) (local $steps i32) (local $i i32) (local $anyActive i32)
    (local $dt f32) (local $vDt v128)
    (local $val v128) (local $vel v128) (local $tgt v128)
    (local $k v128) (local $d v128) (local $m v128)

    (if (f32.le (local.get $rawDt) (f32.const 0.0)) (then (return (i32.const 0))))
    (if (f32.gt (local.get $rawDt) (f32.const 0.05)) (then (local.set $rawDt (f32.const 0.05))))
    (if (f32.gt (local.get $rawDt) (f32.const 0.012))
      (then (local.set $steps (i32.trunc_f32_s (f32.ceil (f32.div (local.get $rawDt) (f32.const 0.008))))))
      (else (local.set $steps (i32.const 1))))
    (local.set $dt (f32.div (local.get $rawDt) (f32.convert_i32_s (local.get $steps))))
    (local.set $vDt (f32x4.splat (local.get $dt)))

    (block $done
      (loop $groupLoop
        (br_if $done (i32.ge_s (local.get $g) (local.get $groups)))
        (local.set $addr (i32.add (i32.const 36864) (i32.mul (local.get $g) (i32.const 96))))
        (local.set $val (v128.load offset=0 (local.get $addr)))
        (local.set $vel (v128.load offset=16 (local.get $addr)))
        (local.set $tgt (v128.load offset=32 (local.get $addr)))
        (local.set $k   (v128.load offset=48 (local.get $addr)))
        (local.set $d   (v128.load offset=64 (local.get $addr)))
        (local.set $m   (v128.load offset=80 (local.get $addr)))
        (local.set $i (i32.const 0))

        (loop $sub
          (local.set $vel
            (f32x4.add (local.get $vel)
              (f32x4.mul
                (f32x4.div
                  (f32x4.sub
                    (f32x4.mul (f32x4.neg (local.get $k)) (f32x4.sub (local.get $val) (local.get $tgt)))
                    (f32x4.mul (local.get $d) (local.get $vel)))
                  (local.get $m))
                (local.get $vDt))))
          (local.set $val (f32x4.add (local.get $val) (f32x4.mul (local.get $vel) (local.get $vDt))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $sub (i32.lt_s (local.get $i) (local.get $steps))))

        ;; Check if all 4 lanes settled: |val - tgt| < 0.0008 && |vel| < 0.002
        (if (i32x4.all_true
              (v128.and
                (f32x4.lt (f32x4.abs (f32x4.sub (local.get $val) (local.get $tgt))) (f32x4.splat (f32.const 0.0008)))
                (f32x4.lt (f32x4.abs (local.get $vel)) (f32x4.splat (f32.const 0.002)))))
          (then
            (v128.store offset=0 (local.get $addr) (local.get $tgt))
            (v128.store offset=16 (local.get $addr) (f32x4.splat (f32.const 0.0))))
          (else
            (v128.store offset=0 (local.get $addr) (local.get $val))
            (v128.store offset=16 (local.get $addr) (local.get $vel))
            (local.set $anyActive (i32.const 1))))

        (local.set $g (i32.add (local.get $g) (i32.const 1)))
        (br $groupLoop)))
    (local.get $anyActive))

  ;; --------------------------------------------------------------------------
  ;; hit_test_simd4(px: f32, py: f32, groupCount: i32) -> i32
  ;; Tests 4 UI bounding boxes in parallel per iteration using f32x4 + bitmask.
  ;; --------------------------------------------------------------------------
  (func (export "hit_test_simd4")
    (param $px f32) (param $py f32) (param $groups i32) (result i32)
    (local $g i32) (local $addr i32) (local $mask i32)
    (local $vPx v128) (local $vPy v128)

    (local.set $vPx (f32x4.splat (local.get $px)))
    (local.set $vPy (f32x4.splat (local.get $py)))
    (local.set $g (i32.sub (local.get $groups) (i32.const 1)))

    (block $done
      (loop $scan
        (br_if $done (i32.lt_s (local.get $g) (i32.const 0)))
        (local.set $addr (i32.add (i32.const 49152) (i32.shl (local.get $g) (i32.const 6))))
        (local.set $mask
          (i32x4.bitmask
            (v128.and
              (v128.and
                (f32x4.ge (local.get $vPx) (v128.load offset=0 (local.get $addr)))
                (f32x4.le (local.get $vPx) (v128.load offset=32 (local.get $addr))))
              (v128.and
                (f32x4.ge (local.get $vPy) (v128.load offset=16 (local.get $addr)))
                (f32x4.le (local.get $vPy) (v128.load offset=48 (local.get $addr)))))))
        (if (local.get $mask)
          (then
            (if (i32.and (local.get $mask) (i32.const 8)) (then (return (i32.add (i32.shl (local.get $g) (i32.const 2)) (i32.const 3)))))
            (if (i32.and (local.get $mask) (i32.const 4)) (then (return (i32.add (i32.shl (local.get $g) (i32.const 2)) (i32.const 2)))))
            (if (i32.and (local.get $mask) (i32.const 2)) (then (return (i32.add (i32.shl (local.get $g) (i32.const 2)) (i32.const 1)))))
            (return (i32.shl (local.get $g) (i32.const 2)))))
        (local.set $g (i32.sub (local.get $g) (i32.const 1)))
        (br $scan)))
    (i32.const -1))

  ;; --------------------------------------------------------------------------
  ;; oklab_to_linear_simd4() -> void
  ;; Converts 4 Material You Oklab colors (L,a,b) -> Linear RGB (R,G,B) in 1 SIMD pass.
  ;; --------------------------------------------------------------------------
  (func (export "oklab_to_linear_simd4")
    (local $L v128) (local $a v128) (local $b v128)
    (local $l v128) (local $m v128) (local $s v128)

    (local.set $L (v128.load offset=0 (i32.const 57344)))
    (local.set $a (v128.load offset=16 (i32.const 57344)))
    (local.set $b (v128.load offset=32 (i32.const 57344)))

    ;; l_ = L + 0.3963377774*a + 0.2158037573*b; l = l_^3
    (local.set $l (f32x4.add (local.get $L) (f32x4.add (f32x4.mul (f32x4.splat (f32.const 0.39633778)) (local.get $a)) (f32x4.mul (f32x4.splat (f32.const 0.21580376)) (local.get $b)))))
    (local.set $l (f32x4.mul (local.get $l) (f32x4.mul (local.get $l) (local.get $l))))

    ;; m_ = L - 0.1055613458*a - 0.0638541728*b; m = m_^3
    (local.set $m (f32x4.sub (local.get $L) (f32x4.add (f32x4.mul (f32x4.splat (f32.const 0.10556135)) (local.get $a)) (f32x4.mul (f32x4.splat (f32.const 0.06385417)) (local.get $b)))))
    (local.set $m (f32x4.mul (local.get $m) (f32x4.mul (local.get $m) (local.get $m))))

    ;; s_ = L - 0.0894841775*a - 1.2914855480*b; s = s_^3
    (local.set $s (f32x4.sub (local.get $L) (f32x4.add (f32x4.mul (f32x4.splat (f32.const 0.08948418)) (local.get $a)) (f32x4.mul (f32x4.splat (f32.const 1.2914855)) (local.get $b)))))
    (local.set $s (f32x4.mul (local.get $s) (f32x4.mul (local.get $s) (local.get $s))))

    ;; Linear R, G, B
    (v128.store offset=48 (i32.const 57344)
      (f32x4.add (f32x4.sub (f32x4.mul (f32x4.splat (f32.const 4.0767417)) (local.get $l)) (f32x4.mul (f32x4.splat (f32.const 3.3077116)) (local.get $m))) (f32x4.mul (f32x4.splat (f32.const 0.23096993)) (local.get $s))))
    (v128.store offset=64 (i32.const 57344)
      (f32x4.sub (f32x4.sub (f32x4.mul (f32x4.splat (f32.const 2.6097574)) (local.get $m)) (f32x4.mul (f32x4.splat (f32.const 1.2684380)) (local.get $l))) (f32x4.mul (f32x4.splat (f32.const 0.34131939)) (local.get $s))))
    (v128.store offset=80 (i32.const 57344)
      (f32x4.sub (f32x4.sub (f32x4.mul (f32x4.splat (f32.const 1.7076147)) (local.get $s)) (f32x4.mul (f32x4.splat (f32.const 0.7034186)) (local.get $m))) (f32x4.mul (f32x4.splat (f32.const 0.00419609)) (local.get $l)))))
)
