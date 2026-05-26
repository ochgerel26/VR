import { DEVICE_INFO, DEVICE_PORTS, LINKS, CABLES, PROTOCOLS } from './data.js';
import { renderDasgalDaalgavar } from './dasgal.js';
import * as THREE from 'three';
import { ModelLoader } from './modelLoader.js';
import { OrbitControls } from 'three/examples/jsm/Addons.js';

// ── Shared globals (ar.js / vr.js import хийнэ) ──────────────
export let camera, scene, renderer, orbitControls;
export let selected = null;
export let hovered  = null;
export let raycaster;
export const mouse = new THREE.Vector2();
export const deviceMeshes = [];
export let modelLoader;
export let currentMode = 'DESKTOP';
const AR_ENABLED = true;
let xrBindingPatched = false;
let arModulePromise = null;

// ── Setter functions (export let-г шууд дахин assign хийхгүй) ─
export function setSelected(v) { selected = v; }
export function setHovered(v)  { hovered  = v; }

function patchBrokenXRProjectionLayers() {
    if (xrBindingPatched) return;
    if (!('XRWebGLBinding' in window)) return;

    const OriginalXRWebGLBinding = window.XRWebGLBinding;
    if (typeof OriginalXRWebGLBinding !== 'function') return;

    function LegacyXRWebGLBinding(...args) {
        return Reflect.construct(OriginalXRWebGLBinding, args, OriginalXRWebGLBinding);
    }

    LegacyXRWebGLBinding.prototype = Object.create(null);
    Object.defineProperty(LegacyXRWebGLBinding, 'name', {
        value: 'XRWebGLBinding',
        configurable: true,
    });

    try {
        window.XRWebGLBinding = LegacyXRWebGLBinding;
        xrBindingPatched = true;
        console.warn('WebXR projection layers were disabled globally to avoid XRWebGLBinding session crashes.');
    } catch (error) {
        console.warn('Could not patch XRWebGLBinding globally. WebXR may still crash on this browser.', error);
    }
}

// ═════════════════════════════════════════════════════════════
//  CORE INIT  — ar.js / vr.js дуудна
// ═════════════════════════════════════════════════════════════
export async function initCore(mode) {
    currentMode = mode;
    patchBrokenXRProjectionLayers();
    scene  = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 20);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(devicePixelRatio);
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type    = THREE.PCFShadowMap;
    renderer.outputColorSpace  = THREE.SRGBColorSpace;

    if (mode === 'AR' || mode === 'VR') renderer.xr.enabled = true;

    raycaster = new THREE.Raycaster();
    renderer.domElement.addEventListener('click',     onCanvasClick);
    renderer.domElement.addEventListener('touchend',  onTouch, { passive: false });
    renderer.domElement.addEventListener('mousemove', onMouseMove);

    document.querySelector('#scene-container').appendChild(renderer.domElement);

    // ── Load models ──────────────────────────────────────────
    modelLoader = new ModelLoader();
    await modelLoader.loadModels(scene);

    // Key тэмдэглэл — DEVICE_INFO lookup-д ашиглана
    modelLoader.m_router.userData.key = 'm_router';
    modelLoader.m_switch.userData.key = 'm_switch';
    modelLoader.m_server.userData.key = 'm_server';
    modelLoader.m_pc.userData.key = 'm_pc';
    modelLoader.m_mouse.userData.key = 'm_mouse';
    modelLoader.m_table.userData.key = 'm_table';
    modelLoader.m_firewall.userData.key = 'm_firewall';

    deviceMeshes.push(
        modelLoader.m_router,
        modelLoader.m_switch,
        modelLoader.m_server,
        modelLoader.m_pc,
        modelLoader.m_mouse,
        modelLoader.m_firewall,
        modelLoader.m_table,
    );

    applyTransforms();
    setupLights();
    
   
    
    window.addEventListener('resize', onWindowResize);
}

// ── Model transforms ──────────────────────────────────────────
export function applyTransforms() {
    modelLoader.m_router.rotation.y = -Math.PI / 8;
    modelLoader.m_router.position.set(1, 0, 2);

    modelLoader.m_pc.scale.set(5, 5, 5);
    modelLoader.m_pc.rotation.y = -Math.PI / 2;
    modelLoader.m_pc.position.set(1, 0, -0.25);
    stylePcDisplay(modelLoader.m_pc);

    modelLoader.m_switch.scale.set(0.1, 0.1, 0.1);
    modelLoader.m_switch.rotation.y = Math.PI / 2;
    modelLoader.m_switch.rotation.x = 0.005;
    modelLoader.m_switch.position.set(2, -0.5, 0);

    modelLoader.m_table.scale.set(8.5, 8.5, 8.5);
    modelLoader.m_table.rotation.y = -Math.PI / 2;
    modelLoader.m_table.position.set(0, -5.5, 0);

    modelLoader.m_mouse.scale.set(0.075, 0.075, 0.075);
    modelLoader.m_mouse.rotation.y = -Math.PI / 2;
    modelLoader.m_mouse.position.set(-1, 0, 3);

    modelLoader.m_server.scale.set(5, 5, 5);
    modelLoader.m_server.rotation.y = -Math.PI / 2;
    modelLoader.m_server.position.set(0, -5.5, 7.5);

    modelLoader.m_firewall.scale.set(10, 10, 10);
    modelLoader.m_firewall.rotation.y = Math.PI / 2;
    modelLoader.m_firewall.rotation.x = 0.005;
    modelLoader.m_firewall.position.set(-0.3, 0.8, -1);
}

function stylePcDisplay(pcRoot) {
    if (!pcRoot) return;

    pcRoot.traverse(obj => {
        if (!obj.isMesh || !obj.material) return;

        const meshName = obj.name?.toLowerCase?.() ?? '';
        const materialName = obj.material.name?.toLowerCase?.() ?? '';
        const isScreen =
            meshName.includes('screen') ||
            meshName.includes('display') ||
            materialName.includes('screen') ||
            materialName.includes('display');

        if (!isScreen) return;

        obj.material = obj.material.clone();
        obj.material.map = null;
        obj.material.emissiveMap = null;
        obj.material.color?.setHex?.(0x050505);
        obj.material.emissive?.setHex?.(0x000000);
        obj.material.emissiveIntensity = 0;
        if ('roughness' in obj.material) obj.material.roughness = 0.92;
        if ('metalness' in obj.material) obj.material.metalness = 0.08;
        obj.material.needsUpdate = true;
        obj.userData.lockDisplayDark = true;
    });
}

// ── Lights ────────────────────────────────────────────────────
function setupLights() {
    scene.add(new THREE.AmbientLight(0xffffff, 5));
    const dir = new THREE.DirectionalLight(0xffffff, 5);
    dir.position.set(5, 15, 5);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    scene.add(dir);
}

// ── OrbitControls тохируулах (vr.js дуудна) ──────────────────
export function setupOrbitControls() {
    orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.target.set(0, 1, 0);
    orbitControls.update();
    return orbitControls;
}

// ── NDC helper ────────────────────────────────────────────────
function getNDC(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    return {
        x:  ((cx - r.left) / r.width)  * 2 - 1,
        y: -((cy - r.top)  / r.height) * 2 + 1,
    };
}

// ── Root model ────────────────────────────────────────────────
export function getRootModel(mesh) {
    let r = mesh;
    while (r.parent && r.parent !== scene) r = r.parent;
    return r;
}

// ── Highlight ─────────────────────────────────────────────────
export function applyHighlight(root, on) {
    root.traverse(obj => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.userData.lockDisplayDark) return;
        if (!obj.userData.origEmissive) {
            obj.userData.origEmissive =
                obj.material.emissive?.clone() ?? new THREE.Color(0);
            obj.userData.origEmissiveIntensity =
                obj.material.emissiveIntensity ?? 0;
        }
        obj.material.emissive = on
            ? new THREE.Color(0x446688)
            : obj.userData.origEmissive.clone();
        obj.material.emissiveIntensity = on
            ? 0.6
            : obj.userData.origEmissiveIntensity;
        obj.material.needsUpdate = true;
    });
}

// ═════════════════════════════════════════════════════════════
//  CLICK / TOUCH / HOVER
// ═════════════════════════════════════════════════════════════
function onCanvasClick(e) {
    if (currentMode === 'AR') return;

    const { x, y } = getNDC(e.clientX, e.clientY);
    mouse.set(x, y);
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(deviceMeshes, true);
    if (hits.length > 0) selectDevice(hits[0].object, e.clientX, e.clientY);
    else closePanel();
}

function onTouch(e) {
    if (currentMode === 'AR') return;

    e.preventDefault();
    const t = e.changedTouches[0];
    const { x, y } = getNDC(t.clientX, t.clientY);
    mouse.set(x, y);
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(deviceMeshes, true);
    if (hits.length > 0) selectDevice(hits[0].object, t.clientX, t.clientY);
    else closePanel();
}

function onMouseMove(e) {
    if (currentMode === 'AR') {
        if (renderer?.domElement) renderer.domElement.style.cursor = 'default';
        const tip = document.getElementById('tip');
        if (tip) tip.style.display = 'none';
        return;
    }

    const { x, y } = getNDC(e.clientX, e.clientY);
    mouse.set(x, y);
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(deviceMeshes, true);
    const tip  = document.getElementById('tip');

    if (hits.length > 0) {
        const root = getRootModel(hits[0].object);
        renderer.domElement.style.cursor = 'pointer';
        if (hovered && hovered !== root) unhover(hovered);
        hovered = root;
        applyHighlight(root, false);
        if (tip) {
            const info = DEVICE_INFO[root.userData.key];
            tip.style.display = 'block';
            tip.style.left    = (e.clientX + 14) + 'px';
            tip.style.top     = (e.clientY - 10) + 'px';
            tip.textContent   = (info?.name ?? root.userData.key ?? 'Object') + ' — дарж харах';
        }
    } else {
        renderer.domElement.style.cursor = 'grab';
        if (hovered) { unhover(hovered); hovered = null; }
        if (tip) tip.style.display = 'none';
    }
}

function unhover(root) {
    if (root === selected) return;
    applyHighlight(root, false);
}

// ═════════════════════════════════════════════════════════════
//  SELECT → POPUP
// ═════════════════════════════════════════════════════════════
function selectDevice(mesh, cx, cy) {
    const root = getRootModel(mesh);
    if (selected && selected !== root) applyHighlight(selected, false);
    selected = root;
    applyHighlight(root, true);
    const info = DEVICE_INFO[root.userData.key];
    if (info) showPanel(info, root, cx, cy);
    else console.log('No DEVICE_INFO for:', root.userData.key);
}

const POPUP_DEVICE_CONTENT = {
    m_router: {
        icon: 'R',
        name: 'ROUTER',
        type: 'Сүлжээ чиглүүлэгч төхөөрөмж',
        info: [
            'Өөр өөр сүлжээнүүдийн хооронд packet дамжуулж хамгийн зөв замыг сонгодог.',
            'LAN, WAN, gateway, NAT, DHCP зэрэг үндсэн сүлжээний үүргийг гүйцэтгэнэ.',
            'IP address дээр тулгуурлан OSI Layer 3 түвшинд ажилладаг.',
            'Гэрийн болон байгууллагын интернэтийн гол гарах цэг болдог.',
        ],
    },
    m_switch: {
        icon: 'S',
        name: 'SWITCH',
        type: 'Дотоод сүлжээний холбогч',
        info: [
            'LAN дотор төхөөрөмжүүдийг хооронд нь холбож frame дамжуулдаг.',
            'MAC address суралцаж мэдээллийг зөв порт руу илгээдэг.',
            'PC, server, router, firewall зэрэг төхөөрөмжүүдийг нэг сүлжээнд нэгтгэнэ.',
            'VLAN ашиглан сүлжээг хэсэгчлэн тусгаарлах боломжтой.',
        ],
    },
    m_server: {
        icon: 'SV',
        name: 'SERVER',
        type: 'Үйлчилгээ үзүүлэгч төхөөрөмж',
        info: [
            'DNS, DHCP, Web, file зэрэг сүлжээний үйлчилгээ үзүүлдэг.',
            'Client төхөөрөмжүүдийн хүсэлтэд хариу өгч өгөгдөл боловсруулна.',
            'Ихэвчлэн тогтмол IP address ашиглаж тасралтгүй ажилладаг.',
            'HTTP/HTTPS, FTP/SSH, SMTP зэрэг протоколуудыг дэмжинэ.',
        ],
    },
    m_pc: {
        icon: 'PC',
        name: 'PC / CLIENT',
        type: 'Хэрэглэгчийн төгсгөлийн төхөөрөмж',
        info: [
            'Хэрэглэгчийн сүлжээнд холбогдох үндсэн endpoint төхөөрөмж.',
            'DHCP-ээр IP авч DNS ашиглан домэйн нэрийг олдог.',
            'HTTP/HTTPS ашиглан web үйлчилгээ рүү хандана.',
            'Ping/ICMP ашиглан сүлжээний холболт шалгаж болно.',
        ],
    },
    m_firewall: {
        icon: 'FW',
        name: 'FIREWALL',
        type: 'Сүлжээний хамгаалалтын төхөөрөмж',
        info: [
            'Дотогш болон гадагш чиглэсэн traffic-ийг дүрмээр шалгаж хамгаална.',
            'ACL, NAT, packet filtering, VPN/IPsec зэрэг хамгаалалтын үүрэгтэй.',
            'Зөвшөөрөгдөөгүй холболт, халдлага, эрсдэлтэй урсгалыг хаана.',
            'Router болон switch-ийн хооронд байрлаж хамгаалалтын зааг үүсгэдэг.',
        ],
    },
};

export function showPanel(d, root, cx, cy) {
    const deviceKey = root.userData.introKey ?? root.userData.key;
    const panelData = {
        ...d,
        ...(POPUP_DEVICE_CONTENT[deviceKey] ?? {}),
    };

    document.getElementById('popup-icon').textContent = panelData.icon;
    const pn = document.getElementById('popup-name');
    pn.textContent = panelData.name;
    pn.style.color  = panelData.color ?? d.color;
    document.getElementById('popup-type').textContent = panelData.type;

    const list = document.getElementById('popup-list');
    list.innerHTML = '';
    panelData.info.forEach(text => {
        const li = document.createElement('li');
        li.textContent = text;
        list.appendChild(li);
    });

    // Populate ports section
    const portsSection = document.getElementById('popup-ports-section');
    const portsContainer = document.getElementById('popup-ports');
    const deviceId = normalizeDeviceDataId(deviceKey);
    const devicePorts = DEVICE_PORTS[deviceId];
    
    if (devicePorts) {
        portsSection.style.display = 'block';
        portsContainer.innerHTML = '';
        devicePorts.ports.forEach(port => {
            const portEl = document.createElement('div');
            portEl.className = 'port-item';
            portEl.innerHTML = `
                <div class="port-item-label">${port.label} <span>${port.type}</span></div>
                <div class="port-item-type">${port.description}</div>
                <div class="port-item-type">Cable: ${getCableDisplayName(port.cable)}</div>
            `;
            portEl.addEventListener('click', () => {
                showPortCableInfo(deviceId, port);
            });
            portsContainer.appendChild(portEl);
        });
    } else {
        portsSection.style.display = 'none';
    }

    // Populate cables section
    const cablesSection = document.getElementById('popup-cables-section');
    const cablesContainer = document.getElementById('popup-cables');
    const connectedLinks = LINKS.filter(link => link.from === deviceId || link.to === deviceId);
    
    if (connectedLinks.length > 0) {
        cablesSection.style.display = 'block';
        cablesContainer.innerHTML = '';
        connectedLinks.forEach(link => {
            const otherDevice = link.from === deviceId ? link.to : link.from;
            const cableType = link.cable;
            const cableInfo = CABLES[cableType] || CABLES['cat5e'];
            const otherDeviceInfo = DEVICE_INFO[`m_${otherDevice}`];
            
            const cableEl = document.createElement('div');
            cableEl.className = 'cable-item';
            cableEl.innerHTML = `
                <div class="cable-item-label">${cableInfo.icon} ${cableInfo.name} <span>${link.length}m</span></div>
                <div class="cable-item-info">→ ${otherDeviceInfo?.name || otherDevice}</div>
            `;
            cablesContainer.appendChild(cableEl);
        });
    } else {
        cablesSection.style.display = 'none';
    }

    const med = document.getElementById('popup-media');
    med.innerHTML = '';
    if (d.mediaType === 'video' && d.mediaSrc) {
        med.innerHTML = `
            <div class="media-lbl">▶ ВИДЕО ТАЙЛБАР</div>
            <div class="vid-wrap">
                <iframe src="${d.mediaSrc}" frameborder="0" allowfullscreen></iframe>
            </div>`;
    } else if (d.mediaType === 'audio') {
        med.innerHTML = `
            <div class="media-lbl">🔊 АУДИО ТАЙЛБАР</div>
            <div class="aud-player">
                <button class="aud-btn" id="aud-btn" onclick="toggleAudio('${d.id}')">▶</button>
                <div class="aud-info">
                    <div class="aud-title">${d.name} тайлбар</div>
                    <div class="aud-status" id="aud-st">Дарж тоглуулна уу</div>
                    <div class="aud-bar"><div class="aud-fill" id="aud-fill"></div></div>
                </div>
            </div>`;
    }

    const popup = document.getElementById('popup');
    popup.style.display = 'block';
    popup.style.left = '';
    popup.style.right = '';
    popup.style.top = '';
    popup.style.bottom = '';

    // Popup байрлал тооцоолох
    requestAnimationFrame(() => {
        const arrow = document.getElementById('popup-arrow');

        if (innerWidth <= 640) {
            popup.style.left = '12px';
            popup.style.right = '12px';
            popup.style.top = 'auto';
            popup.style.bottom = '12px';
            if (arrow) arrow.style.display = 'none';
            return;
        }

        const pw = popup.offsetWidth || 300;
        const ph = popup.offsetHeight || 260;
        let left = (cx ?? innerWidth / 2) + 20;
        let top  = (cy ?? innerHeight / 2) - 40;

        if (left + pw > innerWidth - 10) {
            left = (cx ?? innerWidth / 2) - pw - 20;
            if (arrow) arrow.style.cssText = 'display:block;position:absolute;right:-6px;left:auto;top:20px;width:10px;height:10px;background:rgba(4,12,26,0.97);border-right:1px solid rgba(0,245,255,.3);border-top:1px solid rgba(0,245,255,.3);border-left:none;border-bottom:none;transform:rotate(45deg)';
        } else {
            if (arrow) arrow.style.cssText = 'display:block;position:absolute;left:-6px;right:auto;top:20px;width:10px;height:10px;background:rgba(4,12,26,0.97);border-left:1px solid rgba(0,245,255,.3);border-bottom:1px solid rgba(0,245,255,.3);border-right:none;border-top:none;transform:rotate(-45deg)';
        }
        if (top + ph > innerHeight - 10) top = innerHeight - ph - 10;
        if (top < 10) top = 10;
        if (left < 10) left = 10;
        popup.style.left = left + 'px';
        popup.style.top  = top  + 'px';
    });
}

export function showPortPanel(d, root, port, cx, cy) {
    showPanel(d, root, cx, cy);
    requestAnimationFrame(() => {
        const deviceKey = root.userData.introKey ?? root.userData.key;
        const deviceId = normalizeDeviceDataId(deviceKey);
        showPortCableInfo(deviceId, port);
    });
}

function normalizeDeviceDataId(key) {
    return String(key ?? '').replace(/^m_/, '');
}

function getCableDisplayName(cableKey) {
    return CABLES[cableKey]?.name ?? cableKey ?? 'Unknown cable';
}

function showPortCableInfo(deviceId, port) {
    const cablesSection = document.getElementById('popup-cables-section');
    const cablesContainer = document.getElementById('popup-cables');
    if (!cablesSection || !cablesContainer) return;

    const cableInfo = CABLES[port.cable] ?? CABLES.cat5e;
    const compatible = getCompatibleCableHint(deviceId, port);
    cablesSection.style.display = 'block';
    cablesContainer.innerHTML = `
        <div class="cable-item">
            <div class="cable-item-label">${cableInfo?.icon ?? ''} ${port.label} <span>${port.type}</span></div>
            <div class="cable-item-info">${port.description}</div>
            <div class="cable-item-info">Recommended cable: ${cableInfo?.name ?? port.cable}</div>
            <div class="cable-item-info">Use with: ${compatible}</div>
        </div>
    `;
}

function getCompatibleCableHint(deviceId, port) {
    if (port.type === 'AC') return 'Power source only';
    if (port.type === 'USB') return 'USB peripheral devices';

    const ethernetHints = {
        router: 'Switch with Straight-through, Router with Serial',
        switch: 'Router/PC/Server/Firewall with Straight-through, Switch with Cross-over',
        server: 'Switch with Straight-through',
        pc: 'Switch with Straight-through, PC with Cross-over',
        firewall: 'Switch/Router with Straight-through',
    };

    return ethernetHints[deviceId] ?? 'Ethernet network devices';
}

function closePanel() {
    document.getElementById('popup').style.display = 'none';
    if (selected) { applyHighlight(selected, false); selected = null; }
}

window.closePanel = closePanel;

function showMRModeMenu() {
    console.log('📱 MR Mode Menu дуудагдлаа');
    currentMode = 'DESKTOP';
    
    // AR/VR горимыг идэвхгүй болгож, энгийн desktop render руу шилжинэ
    if (renderer) {
        renderer.xr.enabled = false;
        
        // ШИНЭ: Animation loop-ийг бүрэн цэвэрлэх
        if (renderer.xr.isPresenting) {
            renderer.xr.setAnimationLoop(null);
            console.log('✅ XR animation loop зогсоосон (showMRModeMenu)');
        }
    }
    
    document.body.classList.remove('mode-select');

    const startScreen = document.getElementById('ar-start');
    if (startScreen) {
        startScreen.style.display = 'none';
        console.log('✅ Start screen нуугдлаа');
    }

    const modeMenu = document.getElementById('mr-mode-menu');
    if (modeMenu) {
        modeMenu.style.display = 'flex';
        modeMenu.style.visibility = 'visible'; // ШИНЭ: visibility шалгалт
        modeMenu.style.opacity = '1'; // ШИНЭ: opacity шалгалт
        modeMenu.style.zIndex = '10060';
        console.log('✅ MR Mode Menu харагдаж байна');
    } else {
        console.error('❌ mr-mode-menu олдсонгүй!');
    }

    const arButton = document.getElementById('ARButton');
    if (arButton) arButton.style.display = 'none';

    const arExitButton = document.getElementById('ar-exit-menu');
    if (arExitButton) arExitButton.style.display = 'none';

    showMRModePanel(null);
    
    // ШИНЭ: Canvas-ийн background өнгийг засах (white screen-ийг засах)
    if (renderer && renderer.domElement) {
        renderer.domElement.style.background = 'transparent';
    }
    
    // ШИНЭ: Body overflow reset
    document.body.style.overflow = 'auto';
    
    console.log('✅ MR Mode Menu дэлгэц бэлэн болсон');
}

function hideAROverlays() {
    [
        'ARButton',
        'ar-menu-container',
        'ar-status-panel',
        'ar-config-modal',
        'ar-exit-menu',
        'popup',
        'protocols-panel',
    ].forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;

        element.style.display = 'none';
        element.classList?.remove('active');
    });
}

function hideMRModeMenu() {
    const modeMenu = document.getElementById('mr-mode-menu');
    if (modeMenu) modeMenu.style.display = 'none';
}

function showStartScreen() {
    console.log('🏠 Start Screen дуудагдлаа');
    currentMode = 'DESKTOP';
    hideAROverlays();
    hideMRModeMenu();
    
    // ШИНЭ: Renderer-ийн XR mode-ийг бүрэн унтраах
    if (renderer) {
        renderer.xr.enabled = false;
        if (renderer.xr.isPresenting) {
            renderer.xr.setAnimationLoop(null);
            console.log('✅ XR animation loop зогсоосон (showStartScreen)');
        }
    }

    const startScreen = document.getElementById('ar-start');
    if (startScreen) {
        startScreen.style.display = 'flex';
        startScreen.style.visibility = 'visible'; // ШИНЭ: visibility
        startScreen.style.opacity = '1'; // ШИНЭ: opacity
        console.log('✅ Start Screen харагдаж байна');
    } else {
        console.error('❌ ar-start олдсонгүй!');
    }

    document.body.classList.add('mode-select');
    
    // ШИНЭ: Canvas background засах
    if (renderer && renderer.domElement) {
        renderer.domElement.style.background = 'transparent';
    }
    
    // ШИНЭ: Body overflow reset
    document.body.style.overflow = 'auto';
    
    console.log('✅ Start Screen бэлэн болсон');
}

function showMRModePanel(name) {
    document.querySelectorAll('.mr-mode-panel').forEach((panel) => {
        panel.classList.toggle('is-active', panel.id === `mr-panel-${name}`);
    });

    document.querySelectorAll('.mr-mode-option').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.panel === name);
    });
}

function launchMRMode(mode, options = {}) {
    if (!AR_ENABLED) {
        console.info('AR is temporarily disabled.');
        return;
    }

    currentMode = 'AR';
    document.body.classList.remove('mode-select');
    hideMRModeMenu();
    const arButton = document.getElementById('ARButton');
    if (arButton) arButton.style.display = 'block';

    const popup = document.getElementById('popup');
    if (popup) popup.style.display = 'none';

    if (!arModulePromise) {
        arModulePromise = import('./ar.js').then((module) => {
            module.initAR({ mode, ...options });
            return module;
        });
        return;
    }

    arModulePromise.then((module) => module.setARMode?.(mode, options));
}

function launchMRExperiment() {
    launchMRMode('experiment');
}

function launchMRIntro() {
    launchMRMode('intro');
}

function launchConfiguredMR(options) {
    launchMRMode('experiment', options);
}

document.getElementById('mr-mode-back')?.addEventListener('click', showStartScreen);
window.addEventListener('mr:return-menu', showStartScreen);

document.querySelectorAll('.mr-mode-option').forEach((button) => {
    button.addEventListener('click', () => {
        const panelName = button.dataset.panel;
        if (panelName === 'experiment') {
            launchMRExperiment();
            return;
        }
        if (panelName === 'devices') {
            launchMRIntro();
            return;
        }

        showMRModePanel(panelName);
    });
});

window.showMRModeMenu = showMRModeMenu;
window.showStartScreen = showStartScreen;
renderDasgalDaalgavar('dasgal-list', {
    onStartAR: launchConfiguredMR,
});

// ── Resize ────────────────────────────────────────────────────
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    // WebXR сесс (AR/VR) ажиллаж байх үед renderer-ийн хэмжээг 
    // гараар өөрчлөх шаардлагагүй (XR layer өөрөө зохицуулдаг).
    // Зөвхөн DESKTOP горимд үндсэн renderer-ийн хэмжээг шинэчилнэ.
    if (renderer && !renderer.xr.isPresenting) {
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
}

// ── Entry points ──────────────────────────────────────────────
window.startAR = function () {
    showMRModeMenu();
};

window.startVR = function () {
    document.body.classList.remove('mode-select');
    document.getElementById('ar-start').style.display = 'none';
    // Шууд import биш, dynamic import ашиглана:
    import('./vr.js').then(m => {
        m.initVR();
    });
};

// ── Protocols Panel Functions ──────────────────────────────────
window.openProtocolsPanel = function() {
    const panel = document.getElementById('protocols-panel');
    panel.classList.add('active');
    showProtocolDetails('tcp-ip');
};

window.closeProtocolsPanel = function() {
    const panel = document.getElementById('protocols-panel');
    panel.classList.remove('active');
};

window.showProtocolDetails = function(protocolKey) {
    const protocol = PROTOCOLS[protocolKey];
    if (!protocol) return;

    const detailsContainer = document.getElementById('protocol-details');
    detailsContainer.innerHTML = `
        <div class="protocol-detail-item active">
            <div class="protocol-detail-icon">${protocol.icon}</div>
            <div class="protocol-detail-name">${protocol.name}</div>
            <div class="protocol-detail-osi">${protocol.osiBriefing}</div>
            <div class="protocol-detail-description">${protocol.description}</div>
            <div class="protocol-detail-specs">
                ${protocol.details.map(detail => `<div class="protocol-spec-item">${detail}</div>`).join('')}
            </div>
            <div class="protocol-detail-devices">
                <div class="protocol-devices-label">Ашигладаг төхөөрөмжүүд</div>
                <div class="protocol-device-tags">
                    ${protocol.devices.map(device => {
                        const info = DEVICE_INFO[`m_${device}`];
                        return `<div class="protocol-device-tag">${info?.icon || '•'} ${info?.name || device}</div>`;
                    }).join('')}
                </div>
            </div>
        </div>
    `;

    // Update active tab
    document.querySelectorAll('.protocol-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.protocol === protocolKey);
    });
};

// Protocol tab click handlers
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.protocol-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            showProtocolDetails(tab.dataset.protocol);
        });
    });
});

// AR сешн дуусах үед MR горимын цэс рүү буцах эвэнтийг сонсох
window.addEventListener('ar:session-ended', window.showMRModeMenu);