const siteHeader = document.querySelector(".site-header");
const navToggle = document.querySelector(".nav-toggle");
const navLinks = document.querySelector(".nav-links");

if (siteHeader && navToggle && navLinks) {
  const closeNavigation = () => {
    siteHeader.classList.remove("nav-open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.setAttribute("aria-label", "Otvori navigaciju");
  };

  navToggle.addEventListener("click", () => {
    const isOpen = siteHeader.classList.toggle("nav-open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
    navToggle.setAttribute("aria-label", isOpen ? "Zatvori navigaciju" : "Otvori navigaciju");
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeNavigation);
  });

  document.addEventListener("click", (event) => {
    if (!siteHeader.contains(event.target)) {
      closeNavigation();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeNavigation();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) {
      closeNavigation();
    }
  });
}

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.14 }
);

document.querySelectorAll(".reveal").forEach((element, index) => {
  element.style.transitionDelay = `${Math.min(index % 4, 3) * 80}ms`;
  revealObserver.observe(element);
});

const tabButtons = document.querySelectorAll(".tab-button");
const panels = document.querySelectorAll(".pricing-panel");

tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const target = button.dataset.tab;

    tabButtons.forEach((item) => item.classList.toggle("active", item === button));
    panels.forEach((panel) => panel.classList.toggle("active", panel.id === target));

    document
      .querySelectorAll(`#${target} .reveal`)
      .forEach((element) => element.classList.add("visible"));
  });
});

const cursorLight = document.querySelector(".cursor-light");

if (cursorLight) {
  window.addEventListener("pointermove", (event) => {
    cursorLight.style.left = `${event.clientX}px`;
    cursorLight.style.top = `${event.clientY}px`;
  });
}

const heroVisual = document.querySelector(".hero-visual");

if (heroVisual) {
  window.addEventListener("scroll", () => {
    const progress = Math.min(window.scrollY / 520, 1);
    heroVisual.style.transform = `translateY(${progress * 24}px) scale(${1 - progress * 0.025})`;
  });
}

const heroStack = document.querySelector(".hero-stack");
const morphFrame = document.querySelector(".morph-frame");
const reelMorph = document.querySelector(".reel-morph");
const reelCanvas = document.querySelector(".reel-morph__canvas");
const morphAnchor = document.querySelector(".hero-reel");
const reelFullCard = document.querySelector(".reel-full__card");
const morphImages = document.querySelectorAll(".morph-image");
const reelSources = Array.from(morphImages).map((image) => image.currentSrc || image.src);

if (heroStack && morphFrame && reelMorph && morphAnchor && reelFullCard && morphImages.length) {
  const initDomMorph = () => {
  let activeMorphIndex = 0;
  let ticking = false;
  let morphLoopRunning = false;
  let currentFrame = null;
  let targetFrame = null;

  const mix = (from, to, amount) => from + (to - from) * amount;
  const smooth = (value) => value * value * (3 - 2 * value);

  const renderMorphFrame = () => {
    if (!targetFrame) {
      morphLoopRunning = false;
      return;
    }

    if (!currentFrame) {
      currentFrame = { ...targetFrame };
    }

    const amount = targetFrame.progress < 0.08 ? 1 : 0.16;
    currentFrame.left = mix(currentFrame.left, targetFrame.left, amount);
    currentFrame.top = mix(currentFrame.top, targetFrame.top, amount);
    currentFrame.width = mix(currentFrame.width, targetFrame.width, amount);
    currentFrame.height = mix(currentFrame.height, targetFrame.height, amount);
    currentFrame.radius = mix(currentFrame.radius, targetFrame.radius, amount);
    currentFrame.rotate = mix(currentFrame.rotate, targetFrame.rotate, amount);
    currentFrame.tilt = mix(currentFrame.tilt, targetFrame.tilt, amount);
    currentFrame.lift = mix(currentFrame.lift, targetFrame.lift, amount);
    currentFrame.wobble = mix(currentFrame.wobble, targetFrame.wobble, amount);

    morphFrame.style.setProperty("--morph-left", `${currentFrame.left.toFixed(1)}px`);
    morphFrame.style.setProperty("--morph-top", `${currentFrame.top.toFixed(1)}px`);
    morphFrame.style.setProperty("--morph-width", `${currentFrame.width.toFixed(1)}px`);
    morphFrame.style.setProperty("--morph-height", `${currentFrame.height.toFixed(1)}px`);
    morphFrame.style.setProperty("--morph-radius", `${Math.max(currentFrame.radius, 0.42).toFixed(2)}rem`);
    morphFrame.style.setProperty("--morph-rotate", `${currentFrame.rotate.toFixed(2)}deg`);
    morphFrame.style.setProperty("--morph-tilt", `${currentFrame.tilt.toFixed(2)}deg`);
    morphFrame.style.setProperty("--morph-lift", `${currentFrame.lift.toFixed(1)}px`);
    morphFrame.style.setProperty("--morph-wobble", `${currentFrame.wobble.toFixed(1)}px`);

    const delta =
      Math.abs(currentFrame.left - targetFrame.left) +
      Math.abs(currentFrame.top - targetFrame.top) +
      Math.abs(currentFrame.width - targetFrame.width) +
      Math.abs(currentFrame.height - targetFrame.height) +
      Math.abs(currentFrame.rotate - targetFrame.rotate);

    if (delta > 0.35 || targetFrame.visible) {
      window.requestAnimationFrame(renderMorphFrame);
    } else {
      morphLoopRunning = false;
    }
  };

  const updateMorph = () => {
    const rect = heroStack.getBoundingClientRect();
    const travel = Math.max(heroStack.offsetHeight - window.innerHeight, 1);
    const progress = Math.min(Math.max(-rect.top / travel, 0), 1);
    const imageProgress = Math.min(Math.max((progress - 0.18) / 0.78, 0), 1);
    const nextIndex = Math.min(morphImages.length - 1, Math.floor(imageProgress * morphImages.length));
    const anchorRect = morphAnchor.getBoundingClientRect();
    const targetRect = reelFullCard.getBoundingClientRect();
    const morphProgress = Math.min(Math.max(progress / 0.58, 0), 1);
    const ease = 1 - Math.pow(1 - smooth(morphProgress), 3);
    const startWidth = anchorRect.width;
    const startHeight = anchorRect.height;
    const arc = Math.sin(ease * Math.PI);
    const left = anchorRect.left + (targetRect.left - anchorRect.left) * ease + arc * -34;
    const top = anchorRect.top + (targetRect.top - anchorRect.top) * ease + arc * -54;
    const width = startWidth + (targetRect.width - startWidth) * ease;
    const height = startHeight + (targetRect.height - startHeight) * ease;
    const radius = 0.72 - ease * 0.32;
    const rotate = arc * -8 + (1 - ease) * 2.5;
    const tilt = arc * 5.5;
    const lift = arc * -22;
    const wobble = Math.sin(ease * Math.PI * 2) * 18 * (1 - Math.abs(0.5 - ease));
    const morphInView = rect.bottom > 0 && rect.top < window.innerHeight;
    const morphOpacity = progress > 0.01 && morphInView ? 1 : 0;
    const anchorOpacity = progress < 0.02 ? 1 : 0;

    targetFrame = {
      left,
      top,
      width,
      height,
      radius,
      rotate,
      tilt,
      lift,
      wobble,
      progress,
      visible: Boolean(morphOpacity)
    };

    reelMorph.style.setProperty("--reel-morph-opacity", morphOpacity);
    morphAnchor.style.setProperty("--hero-reel-opacity", anchorOpacity);

    if (!morphLoopRunning) {
      morphLoopRunning = true;
      window.requestAnimationFrame(renderMorphFrame);
    }

    if (nextIndex !== activeMorphIndex) {
      activeMorphIndex = nextIndex;
      morphImages.forEach((image, index) => image.classList.toggle("active", index === activeMorphIndex));
    }

    ticking = false;
  };

  const requestMorphUpdate = () => {
    if (!ticking) {
      window.requestAnimationFrame(updateMorph);
      ticking = true;
    }
  };

  updateMorph();
  window.addEventListener("scroll", requestMorphUpdate, { passive: true });
  window.addEventListener("resize", requestMorphUpdate);
  };

  const initWebglReel = async () => {
    if (!reelCanvas || !window.WebGLRenderingContext) return false;

    try {
      const THREE = await import("./assets/three.module.js");
      const renderer = new THREE.WebGLRenderer({
        canvas: reelCanvas,
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance"
      });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const scene = new THREE.Scene();
      const camera = new THREE.Camera();
      const loader = new THREE.TextureLoader();
      const textures = await Promise.all(
        reelSources.map(
          (source) =>
            new Promise((resolve, reject) => {
              loader.load(
                source,
                (texture) => {
                  texture.colorSpace = THREE.SRGBColorSpace;
                  texture.minFilter = THREE.LinearFilter;
                  texture.magFilter = THREE.LinearFilter;
                  texture.generateMipmaps = false;
                  resolve(texture);
                },
                undefined,
                reject
              );
            })
        )
      );

      const imageAspects = textures.map((texture) => {
        const image = texture.image || {};
        return (image.naturalWidth || image.width || 16) / (image.naturalHeight || image.height || 9);
      });

      const uniforms = {
        uTexture: { value: textures[0] },
        uImageAspect: { value: imageAspects[0] },
        uFrom: { value: new THREE.Vector4(0, 0, 1, 1) },
        uTo: { value: new THREE.Vector4(0, 0, 1, 1) },
        uShow: { value: 0 },
        uVp: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uRadius: { value: 14 },
        uBend: { value: 0 }
      };

      const geometry = new THREE.PlaneGeometry(1, 1, 140, 90);
      const material = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform vec4 uFrom;
          uniform vec4 uTo;
          uniform float uShow;
          uniform vec2 uVp;
          uniform float uBend;
          varying vec2 vUv;
          varying vec2 vRectWH;

          void main() {
            vec2 p = uv;
            float cornerWeight = 1.0 - (pow(p.x * p.x, 0.75) + pow(1.0 - p.y, 1.5)) * 0.5;
            float staggered = smoothstep(cornerWeight * 0.45, 0.55 + cornerWeight * 0.45, uShow);
            vec4 rect = mix(uFrom, uTo, staggered);

            rect.x += mix(rect.z, 0.0, cos(staggered * 6.2831853) * 0.5 + 0.5) * 0.06;

            vec2 screenPosition = rect.xy + p * rect.zw;
            vec2 center = rect.xy + rect.zw * 0.5;
            vec2 relative = screenPosition - center;
            float rotation = (smoothstep(0.0, 1.0, staggered) - staggered) * -1.08;
            float s = sin(rotation);
            float c = cos(rotation);
            relative = mat2(c, -s, s, c) * relative;

            float peel = sin(staggered * 3.14159265) * uBend;
            relative.y += peel * (p.x - 0.5) * (p.x - 0.5) * -0.34;
            relative.x += peel * (p.y - 0.5) * 0.22;

            screenPosition = center + relative;
            vec2 clip = vec2(
              screenPosition.x / uVp.x * 2.0 - 1.0,
              1.0 - screenPosition.y / uVp.y * 2.0
            );

            gl_Position = vec4(clip, 0.0, 1.0);
            vUv = vec2(uv.x, 1.0 - uv.y);
            vRectWH = rect.zw;
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform sampler2D uTexture;
          uniform float uImageAspect;
          uniform float uRadius;
          varying vec2 vUv;
          varying vec2 vRectWH;

          void main() {
            float planeAspect = vRectWH.x / max(vRectWH.y, 1.0);
            vec2 cover = planeAspect > uImageAspect
              ? vec2(uImageAspect / planeAspect, 1.0)
              : vec2(1.0, planeAspect / uImageAspect);
            vec2 sampleUv = (vUv - 0.5) * cover + 0.5;
            vec3 color = texture2D(uTexture, sampleUv).rgb;

            vec2 p = vUv * vRectWH;
            vec2 halfSize = vRectWH * 0.5;
            float radius = min(uRadius, min(halfSize.x, halfSize.y));
            vec2 q = abs(p - halfSize) - (halfSize - vec2(radius));
            float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
            float alpha = 1.0 - smoothstep(-1.0, 1.0, dist);
            gl_FragColor = vec4(color, alpha);
          }
        `
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
      document.documentElement.classList.add("webgl-reel");

      let activeIndex = 0;
      let desiredProgress = 0;
      let renderedProgress = 0;
      let needsFrame = true;
      let visible = false;

      const resize = () => {
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        uniforms.uVp.value.set(window.innerWidth, window.innerHeight);
        needsFrame = true;
      };

      const updateTargets = () => {
        const stackRect = heroStack.getBoundingClientRect();
        const travel = Math.max(heroStack.offsetHeight - window.innerHeight, 1);
        const progress = Math.min(Math.max(-stackRect.top / travel, 0), 1);
        const imageProgress = Math.min(Math.max((progress - 0.18) / 0.78, 0), 1);
        const nextIndex = Math.min(textures.length - 1, Math.floor(imageProgress * textures.length));
        const from = morphAnchor.getBoundingClientRect();
        const to = reelFullCard.getBoundingClientRect();

        uniforms.uFrom.value.set(from.left, from.top, Math.max(1, from.width), Math.max(1, from.height));
        uniforms.uTo.value.set(to.left, to.top, Math.max(1, to.width), Math.max(1, to.height));
        desiredProgress = Math.min(Math.max(progress / 0.58, 0), 1);
        uniforms.uBend.value = Math.sin(desiredProgress * Math.PI) * 58;

        visible = stackRect.bottom > 0 && stackRect.top < window.innerHeight && progress > 0.01;
        reelMorph.style.setProperty("--reel-morph-opacity", visible ? 1 : 0);
        morphAnchor.style.setProperty("--hero-reel-opacity", progress < 0.02 ? 1 : 0);

        if (nextIndex !== activeIndex) {
          activeIndex = nextIndex;
          uniforms.uTexture.value = textures[activeIndex];
          uniforms.uImageAspect.value = imageAspects[activeIndex];
        }

        needsFrame = true;
      };

      const render = () => {
        renderedProgress += (desiredProgress - renderedProgress) * 0.18;
        if (Math.abs(renderedProgress - desiredProgress) < 0.001) {
          renderedProgress = desiredProgress;
        }

        uniforms.uShow.value = renderedProgress;

        if (visible || needsFrame || Math.abs(renderedProgress - desiredProgress) > 0.001) {
          renderer.render(scene, camera);
          needsFrame = false;
        }

        window.requestAnimationFrame(render);
      };

      resize();
      updateTargets();
      render();
      window.addEventListener("scroll", updateTargets, { passive: true });
      window.addEventListener("resize", () => {
        resize();
        updateTargets();
      });

      return true;
    } catch (error) {
      console.warn("WebGL reel unavailable, falling back to DOM morph.", error);
      return false;
    }
  };

  initWebglReel().then((ready) => {
    if (!ready) {
      initDomMorph();
    }
  });
}

const serviceSelect = document.querySelector("#service-select");
const selectedService = new URLSearchParams(window.location.search).get("usluga");

if (serviceSelect && selectedService) {
  const existingOption = Array.from(serviceSelect.options).find(
    (option) => option.value === selectedService || option.textContent === selectedService
  );

  if (existingOption) {
    serviceSelect.value = existingOption.value || existingOption.textContent;
  } else {
    const customOption = new Option(selectedService, selectedService, true, true);
    serviceSelect.add(customOption);
  }
}

const contactForm = document.querySelector(".contact-form");

if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button");
    const status = form.querySelector(".form-status");
    const originalText = button.textContent;
    const formData = new FormData(form);

    button.disabled = true;
    button.textContent = "Šaljem...";
    status.textContent = "";

    try {
      if (!["http:", "https:"].includes(window.location.protocol)) {
        throw new Error("Kontakt forma radi samo kada je stranica pokrenuta preko backend servera.");
      }

      const response = await fetch(`${window.location.origin}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(formData))
      });
      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error("Backend za slanje maila nije dostupan. Pokrenite stranicu s npm start.");
      }

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.message || "Upit nije poslan.");
      }

      status.textContent = result.message;
      form.reset();
      if (serviceSelect && selectedService) {
        serviceSelect.value = selectedService;
      }
    } catch (error) {
      const message = error.message || "";
      status.textContent = message.includes("expected pattern")
        ? "Kontakt forma radi samo kada je stranica pokrenuta preko backend servera."
        : message || "Upit nije poslan. Pokušajte ponovno.";
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });
}
