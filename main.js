const nameItem = document.getElementById('name');
let intervalId;
let originalText = nameItem ? nameItem.innerText : '';

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()';

function playScramble(el, targetText, stepMs = 30, onDone) {
    if (!el || !targetText) return;
    clearInterval(intervalId);

    let iteration = 0;
    intervalId = setInterval(() => {
        let output = '';
        for (let i = 0; i < targetText.length; i++) {
            const ch = targetText[i];
            if (ch === ' ') {
                output += ' ';
            } else if (i < iteration) {
                output += ch;
            } else {
                output += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
            }
        }
        el.textContent = output;
        iteration += 0.5;

        if (iteration >= targetText.length) {
            clearInterval(intervalId);
            el.textContent = targetText;
            if (onDone) onDone();
        }
    }, stepMs);
}

function splitTitleLetters(el, text) {
    el.textContent = '';
    const fragment = document.createDocumentFragment();
    const letters = [];
    for (const ch of text) {
        const span = document.createElement('span');
        span.className = 'title-letter';
        span.textContent = ch === ' ' ? '\u00A0' : ch;
        fragment.appendChild(span);
        letters.push(span);
    }
    el.appendChild(fragment);

    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    function resetLetters() {
        for (const span of letters) {
            span.style.transform = '';
        }
    }

    el.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const spread = 130; // radius of wave in px
        const maxLift = 0.22; // em

        for (const span of letters) {
            const rect = span.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const dist = Math.abs(e.clientX - centerX);

            if (dist < spread) {
                // Smooth cosine bell curve so nearby letters rise naturally
                const t = dist / spread;
                const lift = (Math.cos(t * Math.PI) * 0.5 + 0.5) * maxLift;
                span.style.transform = `translateY(-${lift.toFixed(3)}em)`;
            } else {
                span.style.transform = '';
            }
        }
    });

    el.addEventListener('pointerleave', resetLetters);
}

document.addEventListener("DOMContentLoaded", function() {
    const el = document.getElementById("name");
    if (el) {
        originalText = el.innerText;
        playScramble(el, originalText, 25, () => {
            splitTitleLetters(el, originalText);
        });
    }

    initSocialWave();
    initWinterSnow();
});

// Falling snow from Spikerko/spicy-lyrics (WinterSnow.ts) — December only
function initWinterSnow() {
    if (new Date().getMonth() !== 11) return; // 11 = December
    const isMobile = window.matchMedia && window.matchMedia("(max-width: 720px)").matches;
    if (isMobile) return;
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion && reducedMotion.matches) return;
    if (document.querySelector(".spicy-snow")) return;

    const FLAKES_PER_FULL_HD = 240;
    const MIN_FLAKES = 40;
    const MAX_FLAKES = 400;
    const BASE_AMOUNT = 0.25; // Matches Spicy Lyrics default 100% slider
    const MAX_FRAME_DELTA_S = 0.1;
    const MIN_SNOW_FRAME_MS = 1000 / 90 - 1.5;

    function makeSprite() {
        const size = 64;
        const el = document.createElement("canvas");
        el.width = el.height = size;
        const c = el.getContext("2d");
        if (c) {
            const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
            g.addColorStop(0, "rgba(255, 255, 255, 1)");
            g.addColorStop(0.3, "rgba(255, 255, 255, 0.9)");
            g.addColorStop(0.5, "rgba(230, 236, 245, 0.55)");
            g.addColorStop(0.7, "rgba(70, 85, 105, 0.22)");
            g.addColorStop(1, "rgba(70, 85, 105, 0)");
            c.fillStyle = g;
            c.fillRect(0, 0, size, size);
        }
        return el;
    }

    function createGlFlakes(canvas, sprite) {
        const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, depth: false });
        if (!gl) return null;

        const vsSource = `#version 300 es
in vec2 corner;
in vec4 flake;
uniform vec2 size;
out vec2 uv;
out float alpha;
void main() {
  uv = corner;
  alpha = flake.w;
  vec2 p = flake.xy + (corner * 2.0 - 1.0) * flake.z;
  gl_Position = vec4(p / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
        const fsSource = `#version 300 es
precision mediump float;
uniform sampler2D sprite;
in vec2 uv;
in float alpha;
out vec4 color;
void main() {
  color = texture(sprite, uv) * alpha;
}`;

        const compile = (type, src) => {
            const s = gl.createShader(type);
            if (!s) return null;
            gl.shaderSource(s, src);
            gl.compileShader(s);
            return s;
        };

        let instances = null;
        let sizeUniform = null;
        let ready = false;

        const setup = () => {
            const program = gl.createProgram();
            const vs = compile(gl.VERTEX_SHADER, vsSource);
            const fs = compile(gl.FRAGMENT_SHADER, fsSource);
            if (!program || !vs || !fs) return false;
            gl.attachShader(program, vs);
            gl.attachShader(program, fs);
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
            gl.useProgram(program);

            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
            const corner = gl.getAttribLocation(program, "corner");
            gl.enableVertexAttribArray(corner);
            gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

            instances = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, instances);
            const flake = gl.getAttribLocation(program, "flake");
            gl.enableVertexAttribArray(flake);
            gl.vertexAttribPointer(flake, 4, gl.FLOAT, false, 0, 0);
            gl.vertexAttribDivisor(flake, 1);

            gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

            sizeUniform = gl.getUniformLocation(program, "size");
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.clearColor(0, 0, 0, 0);
            return true;
        };

        ready = setup();
        if (!ready) {
            const ext = gl.getExtension("WEBGL_lose_context");
            if (ext) ext.loseContext();
            return null;
        }
        canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ready = false; });
        canvas.addEventListener("webglcontextrestored", () => { ready = setup(); });

        return {
            draw(data, count, width, height) {
                if (!ready) return;
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.uniform2f(sizeUniform, width, height);
                gl.clear(gl.COLOR_BUFFER_BIT);
                gl.bindBuffer(gl.ARRAY_BUFFER, instances);
                gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 4), gl.STREAM_DRAW);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
            },
        };
    }

    const wrapper = document.createElement("div");
    wrapper.className = "spicy-snow";
    wrapper.setAttribute("aria-hidden", "true");

    const flakesCanvas = document.createElement("canvas");
    wrapper.appendChild(flakesCanvas);
    document.body.appendChild(wrapper);

    const sprite = makeSprite();
    const gl = createGlFlakes(flakesCanvas, sprite);
    const ctx = gl ? null : flakesCanvas.getContext("2d");
    let glData = new Float32Array(0);
    let flakes = [];
    let flakeCount = 0;
    let width = 0;
    let height = 0;
    let lastTimestamp = 0;

    function makeFlake(randomY) {
        const depth = Math.random() ** 2;
        return {
            x: Math.random() * width,
            y: randomY ? Math.random() * height : -10,
            depth,
            radius: 2.5 + depth * 5,
            fallSpeed: 14 + depth * 46,
            swayPhase: Math.random() * Math.PI * 2,
            swaySpeed: 0.3 + Math.random() * 0.7,
            swayAmount: 6 + depth * 18,
            opacity: 0.4 + depth * 0.4,
        };
    }

    function populate() {
        const target = Math.round(((width * height) / (1920 * 1080)) * FLAKES_PER_FULL_HD * BASE_AMOUNT);
        flakeCount = Math.round(Math.max(MIN_FLAKES * BASE_AMOUNT, Math.min(MAX_FLAKES * BASE_AMOUNT, target)));
        while (flakes.length < flakeCount) flakes.push(makeFlake(true));
        if (flakes.length > flakeCount) flakes.length = flakeCount;
    }

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        const dpr = window.devicePixelRatio || 1;
        flakesCanvas.width = Math.round(width * dpr);
        flakesCanvas.height = Math.round(height * dpr);
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        populate();
    }

    function frame(timestamp) {
        if (!gl && lastTimestamp && timestamp - lastTimestamp < MIN_SNOW_FRAME_MS) {
            requestAnimationFrame(frame);
            return;
        }
        const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, MAX_FRAME_DELTA_S) : 0;
        lastTimestamp = timestamp;
        const wind = Math.sin(timestamp * 0.00018) * 14;

        if (ctx) ctx.clearRect(0, 0, width, height);
        if (gl && glData.length < flakes.length * 4) glData = new Float32Array(flakes.length * 8);
        let drawn = 0;

        for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.y += f.fallSpeed * dt;
            f.x += wind * (0.4 + 0.6 * f.depth) * dt;
            f.swayPhase += f.swaySpeed * dt;
            const margin = f.radius + f.swayAmount;
            if (f.x < -margin) f.x += width + margin * 2;
            else if (f.x > width + margin) f.x -= width + margin * 2;
            const x = f.x + Math.sin(f.swayPhase) * f.swayAmount;

            if (f.y - f.radius > height) {
                Object.assign(f, makeFlake(false));
                f.y = -f.radius;
                continue;
            }

            if (ctx) {
                const size = f.radius * 2;
                ctx.globalAlpha = f.opacity;
                ctx.drawImage(sprite, x - f.radius, f.y - f.radius, size, size);
            } else {
                const j = drawn++ * 4;
                glData[j] = x;
                glData[j + 1] = f.y;
                glData[j + 2] = f.radius;
                glData[j + 3] = f.opacity;
            }
        }

        if (ctx) ctx.globalAlpha = 1;
        else gl.draw(glData, drawn, width, height);

        requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(() => wrapper.classList.add("visible"));
    requestAnimationFrame(frame);
}

function initSocialWave() {
    const containers = Array.from(document.querySelectorAll(".social-icons"));
    if (!containers.length) return;

    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const icons = Array.from(document.querySelectorAll(".socials"));
    const spread = 125; // radius of wave in px
    const maxLift = 6; // px upward
    const maxScale = 0.08; // subtle extra scale at peak

    function resetIcons() {
        for (const icon of icons) {
            icon.style.transform = '';
        }
    }

    document.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;

        let anyNear = false;
        for (const icon of icons) {
            const rect = icon.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const dist = Math.hypot(e.clientX - cx, e.clientY - cy);

            if (dist < spread) {
                anyNear = true;
                const t = dist / spread;
                const factor = Math.cos(t * Math.PI) * 0.5 + 0.5;
                const lift = factor * maxLift;
                const scale = 1 + factor * maxScale;
                icon.style.transform = `translateY(-${lift.toFixed(2)}px) scale(${scale.toFixed(3)})`;
            } else if (icon.style.transform) {
                icon.style.transform = '';
            }
        }
        if (!anyNear) return;
    });

    document.addEventListener('pointerleave', resetIcons);
}