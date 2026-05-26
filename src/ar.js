import * as THREE from 'three';
import { ARButton } from 'three/examples/jsm/Addons.js';
import { onSelect, createIndicator, hitTest } from './hitTest.js';
import { ImageTrackingManager } from './imageTracker.js';
import { CABLES, DEVICE_INFO, DEVICE_PORTS, PROTOCOLS } from './data.js';
import {
    initCore,
    camera,
    scene,
    renderer,
    deviceMeshes,
    modelLoader,
    getRootModel,       
    applyHighlight,
    showPanel,
    showPortPanel,
} from './main.js';

const DEVICE_DEFINITIONS = [
    { key: 'm_router', name: 'Router', type: 'Gateway', defaultHostname: 'RTR-01', defaultIp: '192.168.1.1', icon: 'R', protocols: ['IP', 'ICMP', 'OSPF/RIP', 'NAT', 'DHCP'] },
    { key: 'm_switch', name: 'Switch', type: 'Distribution', defaultHostname: 'SW-01', defaultIp: '192.168.1.2', icon: 'S', protocols: ['Ethernet', 'STP', 'VLAN 802.1Q', 'ARP'] },
    { key: 'm_server', name: 'Server', type: 'Compute', defaultHostname: 'SRV-01', defaultIp: '192.168.1.10', icon: 'SV', protocols: ['HTTP/HTTPS', 'DNS', 'DHCP', 'FTP/SSH', 'SMTP'] },
    { key: 'm_pc', name: 'PC', type: 'Endpoint', defaultHostname: 'PC-01', defaultIp: '192.168.1.20', icon: 'PC', protocols: ['TCP/IP', 'DNS', 'DHCP', 'HTTP/HTTPS', 'ICMP'] },
    { key: 'm_firewall', name: 'Firewall', type: 'Security', defaultHostname: 'FW-01', defaultIp: '192.168.1.254', icon: 'FW', protocols: ['ACL', 'NAT', 'VPN/IPsec', 'TCP/UDP filtering', 'IDS/IPS'] },
];

const INTRO_CARD_TARGETS = [
    { key: 'm_firewall', image: '/resources/firewallcard.png', widthInMeters: 0.16, scale: 0.8 },
    { key: 'm_pc', image: '/resources/pc-card.png', widthInMeters: 0.16, scale: 0.2 },
    { key: 'm_router', image: '/resources/routercard.png', widthInMeters: 0.16, scale: 0.12 },
    { key: 'm_server', image: '/resources/servercard.png', widthInMeters: 0.16, scale: 0.09 },
    { key: 'm_switch', image: '/resources/switchcard.png', widthInMeters: 0.16, scale: 0.005 },
];

const AR_MODEL_SCALES = [0.12, 0.03, 0.09, 1, 2];
const minScale = 0.003;
const maxScale = 20;
const rotateStep = Math.PI / 12;
const scaleStep = 1.12;
const pointerTapThreshold = 14;
const CABLE_TYPE_LABELS = {
    straight: 'Straight-through',
    crossover: 'Cross-over',
    serial: 'Serial',
};
const CABLE_TYPE_COLORS = {
    straight: 0x00f5ff,
    crossover: 0xf59e0b,
    serial: 0xa855f7,
    invalid: 0xff3b30,
};
const CABLE_DISTANCE_LIMITS = {
    straight: 5,
    crossover: 5,
    serial: 5,
};
const CABLE_LEARNING_INFO = {
    straight: {
        title: 'Straight-through cable',
        purpose: 'Өөр төрлийн төхөөрөмжүүдийг холбоход ашиглана.',
        examples: 'Router ↔ Switch, Switch ↔ PC/Server/Firewall.',
        note: 'AR дээр төхөөрөмжүүд хэт хол байвал холболт автоматаар сална.',
    },
    crossover: {
        title: 'Cross-over cable',
        purpose: 'Ижил төрлийн endpoint/switch төхөөрөмжүүдийг шууд холбоход ашиглана.',
        examples: 'Switch ↔ Switch, PC ↔ PC.',
        note: 'Орчин үеийн төхөөрөмж Auto-MDI/MDIX дэмждэг ч сургалтын симуляцид cable төрлийг ялгаж шалгана.',
    },
    serial: {
        title: 'Serial cable',
        purpose: 'Router-уудыг WAN/point-to-point байдлаар хооронд нь холбоход ашиглана.',
        examples: 'Router ↔ Router.',
        note: 'Router хооронд Cross-over биш Serial сонговол зөв гэж тооцно.',
    },
};
const PROTOCOL_LEARNING_KEYS = ['tcp-ip', 'dns', 'dhcp', 'http-https', 'icmp'];
const introRotateSensitivity = 0.018;
const PROTOCOL_LEARNING_INFO = {
    'tcp-ip': {
        title: 'TCP/IP',
        body: 'Интернэт болон LAN сүлжээний үндсэн холбооны багц. IP нь packet-ийг хаашаа явахыг, TCP нь найдвартай хүрэхийг хариуцна.',
        details: ['IP address ашиглана', 'Port дугаараар үйлчилгээ ялгана', 'PC, Router, Server дээр өргөн хэрэглэгдэнэ'],
    },
    dns: {
        title: 'DNS',
        body: 'Domain нэрийг IP address болгон хөрвүүлдэг үйлчилгээ. Жишээ нь website нэрийг серверийн IP рүү олж өгнө.',
        details: ['Port 53', 'Server/Router дээр ажиллаж болно', 'PC web орохдоо DNS асуудаг'],
    },
    dhcp: {
        title: 'DHCP',
        body: 'Төхөөрөмжид IP address, gateway, DNS зэрэг тохиргоог автоматаар олгодог протокол.',
        details: ['Discover, Offer, Request, ACK дараалалтай', 'Router эсвэл Server DHCP өгч болно', 'PC гараар IP бичих шаардлагагүй болно'],
    },
    'http-https': {
        title: 'HTTP/HTTPS',
        body: 'Web хуудас болон web service дамжуулах application протокол. HTTPS нь encryption ашиглаж хамгаална.',
        details: ['HTTP port 80', 'HTTPS port 443', 'Browser ба web server хооронд ашиглагдана'],
    },
    icmp: {
        title: 'ICMP',
        body: 'Сүлжээний оношлогоо болон алдааны мэдээлэл дамжуулдаг протокол. Ping бол ICMP-ийн хамгийн танил хэрэглээ.',
        details: ['Ping шалгалт', 'Traceroute-д ашиглагдана', 'Router/PC/Firewall дээр хэрэгтэй'],
    },
};
const DEVICE_LEARNING_INFO = {
    m_router: 'Router нь өөр сүлжээнүүдийн хооронд packet чиглүүлж, gateway, NAT, DHCP зэрэг үүрэг гүйцэтгэнэ.',
    m_switch: 'Switch нь LAN дотор төхөөрөмжүүдийг MAC address-аар холбож, frame-ийг зөв порт руу дамжуулна.',
    m_server: 'Server нь DNS, DHCP, Web, file зэрэг үйлчилгээ үзүүлж client төхөөрөмжүүдэд хариу өгнө.',
    m_pc: 'PC нь хэрэглэгчийн endpoint төхөөрөмж бөгөөд IP авч web, DNS, ping зэрэг сүлжээний үйлдэл хийдэг.',
    m_firewall: 'Firewall нь traffic-ийг дүрмээр шалгаж зөвшөөрөх/хаах замаар сүлжээг хамгаална.',
};
const PHYSICAL_CABLE_RULES = {
    //дүрмүүд
    'router:switch': 'straight',
    'router:firewall': 'straight',
    'firewall:router': 'straight',
    'firewall:switch': 'straight',
    'pc:switch': 'straight',
    'server:switch': 'straight',
    'switch:switch': 'crossover',
    'pc:pc': 'crossover',
    'router:router': 'serial',
    'router:server': 'straight',
    'pc:router': 'straight',
    'pc:firewall': 'straight',
    'firewall:server': 'straight',
    'firewall:firewall': 'crossover',
    'pc:server': 'crossover',
    'server:server': 'crossover',
};
const DEVICE_TYPE_BY_KEY = {
    m_router: 'router',
    m_switch: 'switch',
    m_server: 'server',
    m_pc: 'pc',
    m_firewall: 'firewall',
};
const DEVICE_TYPE_ALIASES = {
    router: 'router',
    gateway: 'router',
    switch: 'switch',
    distribution: 'switch',
    server: 'server',
    compute: 'server',
    pc: 'pc',
    client: 'pc',
    endpoint: 'pc',
    firewall: 'firewall',
    security: 'firewall',
};

let session = null;
let arInitialized = false;
let arExperienceMode = 'experiment';
let isTaskBarOpen = true;
let activeModeConfig = null;
let isImageTracked = false;
let imageTrackingSupported = false;
let imageTrackingActive = false;
let imageTracker;
let indicator;
let markerAnchor = null;
let trackedImageMeta = [];
let introCardAnchors = new Map();
let introCardModels = [];

let activeModelIndex = 0;
let isMenuOpen = true;
let selectedDevice = null;
let linkStartDevice = null;
let linkModeActive = false;
let removeLinkStartDevice = null;
let removeLinkModeActive = false;
let nextDeviceId = 1;
let selectedCableType = 'straight';
let cableTypeButtons = [];
let cableTypeStatus = null;
let arLearningInfoPanel = null;
let arLearningInfoTitle = null;
let arLearningInfoBody = null;
let menuCategoryButtons = [];
let menuSlidesTrack = null;
let modelButtons = [];
let cableFeedback = '';
let cableFeedbackTone = 'info';

let placedDevices = [];
let cableLinks = [];

let arStatusPanel = null;
let arStatusText = null;
let arSelectionText = null;

let menuPanelBody = null;
let menuToggleButton = null;
let placeButton = null;
let cableButton = null;
let removeCableButton = null;
let configButton = null;
let rotateLeftButton = null;
let rotateRightButton = null;
let scaleDownButton = null;
let scaleUpButton = null;
let deleteButton = null;
let clearAllButton = null;

let configModal = null;
let configHostnameInput = null;
let configIpInput = null;
let configStatusSelect = null;
let configDeviceLabel = null;
let configDetailsBox = null;
let modalDevice = null;

const placementScale = new THREE.Vector3();
const pointerNdc = new THREE.Vector2();
const tapStart = new THREE.Vector2();
const lastPointer = new THREE.Vector2();
const worldBox = new THREE.Box3();
const linkStartPoint = new THREE.Vector3();
const linkEndPoint = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
let introDragDevice = null;
let introDragMoved = false;
let activePointers = new Map();
let lastPinchDistance = 0;

export async function initAR(options = {}) {
    setARMode(options.mode ?? 'experiment', options);

    if (arInitialized) {
        const arButton = document.getElementById('ARButton');
        if (arButton) arButton.style.display = 'block';
        return;
    }

    await initCore('AR');
    arInitialized = true;

    imageTrackingSupported = supportsImageTracking();
    imageTrackingActive = false;

    imageTracker = new ImageTrackingManager();
    markerAnchor = new THREE.Group();
    markerAnchor.visible = false;
    scene.add(markerAnchor);

    const trackedImages = await loadTrackedImages();

    indicator = createIndicator();
    scene.add(indicator);

    createARButton(trackedImages);
    createARMenuV2();
    createARStatusPanel();
    createConfigModal();
    bindCanvasInteractions();

    renderer.xr.addEventListener('sessionstart', onSessionStart);
    renderer.xr.addEventListener('sessionend', onSessionEnd);

    deviceMeshes.forEach((mesh) => {
        mesh.visible = false;
        markerAnchor.attach(mesh);
    });

    createIntroCardAnchors();

    renderer.setAnimationLoop(renderAR);
}

export function setARMode(mode = 'experiment', options = {}) {
    arExperienceMode = mode === 'intro' ? 'intro' : 'experiment';
    activeModeConfig = arExperienceMode === 'experiment' ? options ?? null : null;

    if (activeModeConfig?.defaultCableType) {
        selectedCableType = activeModeConfig.defaultCableType;
        syncCableTypeButtons();
    }

    applyDeviceFilter();
    updateARStatus();
    updateActionButtonsState();
}

async function loadTrackedImages() {
    trackedImageMeta = [];
    const loadedTargets = [];

    try {
        const image = await imageTracker.loadMarkerImage('/resources/marker.png');
        loadedTargets.push({ image, widthInMeters: 0.2 });
        trackedImageMeta.push({ key: 'all', image: '/resources/marker.png', widthInMeters: 0.2 });
    } catch (error) {
        console.warn('Marker image was not found. Experiment will use hit-test only AR.', error);
    }

    for (const target of INTRO_CARD_TARGETS) {
        try {
            const image = await imageTracker.loadMarkerImage(target.image);
            loadedTargets.push({ image, widthInMeters: target.widthInMeters });
            trackedImageMeta.push(target);
        } catch (error) {
            console.warn(`Intro card image was not found: ${target.image}`, error);
        }
    }

    return loadedTargets;
}

function createIntroCardAnchors() {
    introCardAnchors.forEach((anchor) => anchor.removeFromParent());
    introCardAnchors = new Map();
    introCardModels = [];

    INTRO_CARD_TARGETS.forEach((target) => {
        const definitionIndex = DEVICE_DEFINITIONS.findIndex((definition) => definition.key === target.key);
        const model = modelLoader.getClone(definitionIndex);
        if (!model) return;

        model.userData.key = target.key;
        model.userData.introKey = target.key;
        model.visible = false;
        model.position.set(0, 0, 0);
        model.rotation.set(0, 0, 0);
        model.scale.setScalar(target.scale ?? AR_MODEL_SCALES[definitionIndex] ?? 0.08);
        model.traverse((child) => {
            child.userData.introKey = target.key;
            child.userData.deviceKey = target.key;
        });
        addIntroPortMarkers(model, target.key);

        const anchor = new THREE.Group();
        anchor.userData.introKey = target.key;
        anchor.visible = false;
        anchor.add(model);
        scene.add(anchor);

        introCardAnchors.set(target.key, anchor);
        introCardModels.push(model);
    });
}

function addIntroPortMarkers(model, deviceKey) {
    const deviceType = DEVICE_TYPE_BY_KEY[deviceKey];
    const ports = DEVICE_PORTS[deviceType]?.ports ?? [];
    if (ports.length === 0) return;

    const assignedMeshCount = assignExistingPortMeshes(model, deviceKey, ports);
    if (assignedMeshCount > 0) return;

    const savedScale = model.scale.clone();
    model.scale.setScalar(1);
    model.updateWorldMatrix(true, true);

    const localBox = new THREE.Box3().setFromObject(model);
    model.scale.copy(savedScale);
    if (localBox.isEmpty()) return;

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    localBox.getCenter(center);
    localBox.getSize(size);

    const dataPorts = ports.filter((port) => port.type !== 'AC');
    const visiblePorts = dataPorts.length > 0 ? dataPorts : ports;
    const markerRadius = Math.max(Math.min(size.x, size.y, size.z) * 0.06, 0.018);
    const markerMaterial = new THREE.MeshBasicMaterial({
        color: 0x00f5ff,
        transparent: true,
        opacity: 0,
        depthTest: false,
    });
    markerMaterial.visible = false;

    visiblePorts.forEach((port, index) => {
        const marker = new THREE.Mesh(
            new THREE.SphereGeometry(markerRadius, 18, 10),
            markerMaterial.clone()
        );
        const offset = (index - (visiblePorts.length - 1) / 2) * markerRadius * 3.2;
        marker.position.set(
            center.x + offset,
            center.y + size.y * 0.08,
            localBox.max.z + markerRadius * 1.8
        );
        marker.visible = false;
        marker.renderOrder = 20;
        marker.name = `intro-port-${deviceType}-${port.id}`;
        marker.userData.isIntroPort = true;
        marker.userData.introKey = deviceKey;
        marker.userData.deviceKey = deviceKey;
        marker.userData.port = port;
        model.add(marker);
    });
}

function assignExistingPortMeshes(model, deviceKey, ports) {
    const deviceType = DEVICE_TYPE_BY_KEY[deviceKey];
    let assignedCount = 0;

    model.traverse((child) => {
        if (!child.isMesh) return;

        const meshName = normalizePortToken(child.name);
        const matchedPort = ports.find((port) => {
            if (port.type === 'AC') return false;
            const portTokens = [
                port.id,
                port.label,
                String(port.id).replace(/\d+$/, ''),
                String(port.label).replace(/\d+$/, ''),
                port.type,
                `${deviceType}-${port.id}`,
                `${deviceType}-${port.label}`,
            ].map(normalizePortToken);

            return portTokens.some((token) => token && meshName.includes(token));
        });

        if (!matchedPort) return;

        child.userData.isIntroPort = true;
        child.userData.introKey = deviceKey;
        child.userData.deviceKey = deviceKey;
        child.userData.port = matchedPort;
        assignedCount++;
    });

    return assignedCount;
}

function normalizePortToken(value) {
    return String(value ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

function onSessionStart() {
    session = renderer.xr.getSession();
    imageTrackingActive = Boolean(
        imageTrackingSupported &&
        session &&
        Array.isArray(session.enabledFeatures) &&
        session.enabledFeatures.includes('image-tracking')
    );
    isMenuOpen = true;
    isTaskBarOpen = true;
    updateMenuVisibility();
    closeConfigModal();
    resetInteractionState();

    const menu = document.getElementById('ar-menu-container');
    if (menu) menu.style.display = arExperienceMode === 'experiment' ? 'flex' : 'none';

    if (arStatusPanel) arStatusPanel.style.display = arExperienceMode === 'experiment' ? 'block' : 'none';
    updateARStatus();
    updateActionButtonsState();
}

function onSessionEnd() {
    console.log(' AR Session зогссон - cleanup эхэллээ');
    
    // 1️⃣ WebXR Session утгууд цэвэрлэх
    session = null;
    imageTrackingActive = false;
    isImageTracked = false;
    
    // 2️⃣ THREE.js objects нуух/цэвэрлэх
    if (indicator) indicator.visible = false;
    if (markerAnchor) markerAnchor.visible = false;
    
    introCardAnchors.forEach((anchor) => {
        anchor.visible = false;
    });
    
    deviceMeshes.forEach((mesh) => {
        mesh.visible = false;
    });
    
    // 3️⃣ AR орчны өгөгдлүүдийг цэвэрлэх
    if (imageTracker) imageTracker.reset();
    resetInteractionState();
    clearPlacedScene();
    closeConfigModal();
    
    // 4️⃣ UI элементүүдийг нуух
    const menu = document.getElementById('ar-menu-container');
    if (menu) menu.style.display = 'none';
    
    if (arStatusPanel) arStatusPanel.style.display = 'none';
    
    const arButton = document.getElementById('ARButton');
    if (arButton) arButton.style.display = 'none';
    
    updateActionButtonsState();
    
    // 5️⃣ ШИНЭ: WebXR animation loop зогсоох
    if (renderer && renderer.xr && renderer.xr.isPresenting) {
        // XR session дуусч байгаа тул animation loop-ийг null хийнэ
        renderer.xr.setAnimationLoop(null);
        console.log('✅ XR animation loop зогсоосон');
    }
    
    // 6️⃣ ШИНЭ: WebGL context-ийг сайнаар цэвэрлэх
    // DOM-аас canvas устгахгүй, зөвхөн XR-тэй холбоотой утгуудыг цэвэрлэнэ
    if (renderer) {
        // THREE.js нь renderer.dispose() дуудах нь XR дараа дахин ашиглахад асуудал үүсгэж болно
        // Иймээс зөвхөн XR-ийн утгуудыг л цэвэрлэнэ
        console.log('✅ Renderer бэлэн байна дахин WebXR session-д');
    }
    
    // 7️⃣ Timeout-оор DOM элементүүдийг цэвэрлээд UI буцаах
    window.setTimeout(() => {
        // AR container утгуудыг цэвэрлэх
        const arContainer = document.getElementById('ar-menu-container');
        if (arContainer) {
            arContainer.style.display = 'none';
        }
        
        // Session storage цэвэрлэх
        try {
            sessionStorage.removeItem('arSession');
            sessionStorage.removeItem('arState');
        } catch (e) {
            console.warn('Session storage clean up warning:', e);
        }
        
        console.log('✅ AR cleanup дууслаа');
        
        // AR сешн дууссаныг мэдэгдэж, MR горимын цэс рүү буцах эвэнтийг илгээх
        window.dispatchEvent(new CustomEvent('ar:session-ended'));
        console.log('✅ ar:session-ended эвэнт илгээгдлээ');
        
    }, 100); // Timeout-ийг 80ms-аас 100ms болгосон
}

function createARButton(trackedImages = []) {
    document.getElementById('ARButton')?.remove();

    const sessionInit = {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: document.body },
    };

    if (trackedImages.length > 0 && imageTrackingSupported) {
        sessionInit.optionalFeatures.push('image-tracking');
        sessionInit.trackedImages = trackedImages;
    } else if (trackedImages.length > 0 && !imageTrackingSupported) {
        console.warn('Image tracking is not supported in this browser. Using hit-test only AR.');
    }

    const button = ARButton.createButton(renderer, sessionInit);
    button.style.position = 'absolute';
    button.style.top = '16px';
    button.style.right = '16px';
    button.style.left = 'auto';
    button.style.bottom = 'auto';
    button.style.zIndex = '10020';
    button.style.padding = '12px 14px';
    button.style.borderRadius = '12px';
    button.style.minWidth = '112px';
    button.style.background = 'rgba(4,12,26,0.92)';
    button.style.border = '1px solid rgba(0,245,255,0.32)';
    button.style.color = '#f3fdff';
    document.body.appendChild(button);
}

function createARMenu() {
    document.getElementById('ar-menu-container')?.remove();

    const menuContainer = document.createElement('div');
    menuContainer.id = 'ar-menu-container';
    menuContainer.style.cssText = 'position:absolute; bottom:14px; left:50%; transform:translateX(-50%); display:none; flex-direction:column; width:min(94vw, 440px); max-height:min(68vh, 560px); padding:12px; background:rgba(4,12,26,0.9); border:1px solid rgba(0,245,255,0.28); border-radius:18px; z-index:10000; box-shadow:0 18px 40px rgba(0,0,0,0.3); backdrop-filter:blur(12px); pointer-events:auto; touch-action:manipulation;';
    suppressXRSelect(menuContainer);

    const headerRow = document.createElement('div');
    headerRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:10px;';
    menuContainer.appendChild(headerRow);

    const titleWrap = document.createElement('div');
    titleWrap.style.cssText = 'min-width:0;';
    headerRow.appendChild(titleWrap);

    const title = document.createElement('div');
    title.textContent = 'AR Network Panel';
    title.style.cssText = 'font:600 15px/1.2 system-ui,sans-serif; color:#f3fdff; letter-spacing:0.02em;';
    titleWrap.appendChild(title);

    const subtitle = document.createElement('div');
    subtitle.textContent = 'Төхөөрөмж байрлуулах, тохиргоо нээх, болон кабель ашиглан холбох.';
    subtitle.style.cssText = 'margin-top:6px; font:400 12px/1.35 system-ui,sans-serif; color:#92b8c6;';
    titleWrap.appendChild(subtitle);

    menuToggleButton = document.createElement('button');
    menuToggleButton.type = 'button';
    menuToggleButton.textContent = 'Hide';
    menuToggleButton.style.cssText = 'flex:0 0 auto; min-width:74px; padding:10px 12px; background:rgba(10,24,40,0.92); color:#f3fdff; border:1px solid rgba(0,245,255,0.3); border-radius:10px; cursor:pointer; font-size:12px; font-weight:600; pointer-events:auto; touch-action:manipulation;';
    suppressXRSelect(menuToggleButton);
    menuToggleButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        isMenuOpen = !isMenuOpen;
        updateMenuVisibility();
    };
    headerRow.appendChild(menuToggleButton);

    menuPanelBody = document.createElement('div');
    menuPanelBody.style.cssText = 'margin-top:12px; overflow-y:auto; overflow-x:hidden; padding-right:2px;';
    menuContainer.appendChild(menuPanelBody);

    const modelSection = document.createElement('div');
    menuPanelBody.appendChild(modelSection);

    const modelLabel = document.createElement('div');
    modelLabel.textContent = 'Choose Device';
    modelLabel.style.cssText = 'margin-bottom:8px; font:600 12px/1.2 system-ui,sans-serif; color:#9be7ff; text-transform:uppercase; letter-spacing:0.08em;';
    modelSection.appendChild(modelLabel);

    const modelGrid = document.createElement('div');
    modelGrid.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fit, minmax(100px, 1fr)); gap:8px;';
    modelSection.appendChild(modelGrid);

    const modelButtons = [];
    const modelButtonBaseStyle = 'padding:10px 12px; min-height:42px; background:rgba(10,24,40,0.92); color:white; border:1px solid rgba(0,245,255,0.3); border-radius:10px; cursor:pointer; font-size:13px; pointer-events:auto; touch-action:manipulation;';

    DEVICE_DEFINITIONS.forEach((definition, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerText = definition.name;
        button.style.cssText = modelButtonBaseStyle;
        suppressXRSelect(button);
        button.onclick = (event) => {
            event.preventDefault();
            event.stopPropagation();
            activeModelIndex = index;
            modelButtons.forEach((item) => {
                item.style.background = 'rgba(10,24,40,0.92)';
                item.style.color = '#ffffff';
                item.style.borderColor = 'rgba(0,245,255,0.3)';
            });
            button.style.background = '#00f5ff';
            button.style.color = '#000000';
            button.style.borderColor = '#00f5ff';
            updateARStatus();
        };

        if (index === 0) {
            button.style.background = '#00f5ff';
            button.style.color = '#000000';
            button.style.borderColor = '#00f5ff';
        }

        modelButtons.push(button);
        modelGrid.appendChild(button);
    });

    const primarySection = document.createElement('div');
    primarySection.style.cssText = 'margin-top:14px;';
    menuPanelBody.appendChild(primarySection);

    const primaryLabel = document.createElement('div');
    primaryLabel.textContent = 'Placement And Links';
    primaryLabel.style.cssText = 'margin-bottom:8px; font:600 12px/1.2 system-ui,sans-serif; color:#9be7ff; text-transform:uppercase; letter-spacing:0.08em;';
    primarySection.appendChild(primaryLabel);

    const primaryGrid = document.createElement('div');
    primaryGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px;';
    primarySection.appendChild(primaryGrid);

    placeButton = createPanelButton('Төхөөрөмж байрлуулах', 'rgba(0,180,120,0.45)', 'rgba(0,255,170,0.45)');
    placeButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        placeActiveModel();
    };
    primaryGrid.appendChild(placeButton);

    cableButton = createPanelButton('Кабель хэрэгсэл', 'rgba(38,77,201,0.78)', 'rgba(108,163,255,0.55)');
    cableButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleCableMode();
    };
    primaryGrid.appendChild(cableButton);

    removeCableButton = createPanelButton('Cable Delete', 'rgba(145,54,54,0.9)', 'rgba(255,129,129,0.5)');
    removeCableButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleRemoveCableMode();
    };
    primaryGrid.appendChild(removeCableButton);

    configButton = createPanelButton('Тохиргоо нээх', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    configButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (selectedDevice) openConfigModal(selectedDevice);
    };
    primaryGrid.appendChild(configButton);

    deleteButton = createPanelButton('Устгах', 'rgba(255,0,0,0.7)', '#ff0000');
    deleteButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (selectedDevice) deleteDevice(selectedDevice);
    };
    primaryGrid.appendChild(deleteButton);

    const cableTypeSection = document.createElement('div');
    cableTypeSection.style.cssText = 'margin-top:14px;';
    menuPanelBody.appendChild(cableTypeSection);

    const cableTypeLabel = document.createElement('div');
    cableTypeLabel.textContent = 'Cable Type';
    cableTypeLabel.style.cssText = 'margin-bottom:8px; font:600 12px/1.2 system-ui,sans-serif; color:#9be7ff; text-transform:uppercase; letter-spacing:0.08em;';
    cableTypeSection.appendChild(cableTypeLabel);

    const cableTypeGrid = document.createElement('div');
    cableTypeGrid.style.cssText = 'display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px;';
    cableTypeSection.appendChild(cableTypeGrid);

    cableTypeButtons = [];
    ['straight', 'crossover', 'serial'].forEach((type) => {
        const button = createPanelButton(CABLE_TYPE_LABELS[type], 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
        button.onclick = (event) => {
            event.preventDefault();
            event.stopPropagation();
            selectedCableType = type;
            syncCableTypeButtons();
            showCableLearningInfo(type);
            updateARStatus();
        };
        cableTypeButtons.push(button);
        cableTypeGrid.appendChild(button);
    });

    cableTypeStatus = document.createElement('div');
    cableTypeStatus.style.cssText = 'margin-top:8px; font-size:12px; line-height:1.4; color:#92b8c6;';
    cableTypeSection.appendChild(cableTypeStatus);

    const protocolSection = createMenuSection('Protocols');
    protocolSection.style.marginTop = '14px';
    cableSlide.appendChild(protocolSection);

    const protocolGrid = document.createElement('div');
    protocolGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px;';
    protocolSection.appendChild(protocolGrid);

    PROTOCOL_LEARNING_KEYS.forEach((protocolKey) => {
        const protocol = PROTOCOLS[protocolKey];
        if (!protocol) return;

        const button = createPanelButton(protocol.name, 'rgba(37,53,77,0.95)', protocol.color ?? 'rgba(120,196,255,0.35)');
        button.onclick = (event) => {
            event.preventDefault();
            event.stopPropagation();
            showProtocolLearningInfo(protocolKey);
        };
        protocolGrid.appendChild(button);
    });

    const transformSection = document.createElement('div');
    transformSection.style.cssText = 'margin-top:14px;';
    menuPanelBody.appendChild(transformSection);

    const transformLabel = document.createElement('div');
    transformLabel.textContent = 'Rotate And Scale';
    transformLabel.style.cssText = 'margin-bottom:8px; font:600 12px/1.2 system-ui,sans-serif; color:#9be7ff; text-transform:uppercase; letter-spacing:0.08em;';
    transformSection.appendChild(transformLabel);

    const transformGrid = document.createElement('div');
    transformGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px;';
    transformSection.appendChild(transformGrid);

    rotateLeftButton = createPanelButton('Зүүн эргүүлэх', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    rotateLeftButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        rotateSelectedDevice(-rotateStep);
    };
    transformGrid.appendChild(rotateLeftButton);

    rotateRightButton = createPanelButton('баруун тийш эргүүлэх', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    rotateRightButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        rotateSelectedDevice(rotateStep);
    };
    transformGrid.appendChild(rotateRightButton);

    scaleDownButton = createPanelButton('хэмжээ багасгах', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    scaleDownButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        scaleSelectedDevice(1 / scaleStep);
    };
    transformGrid.appendChild(scaleDownButton);

    scaleUpButton = createPanelButton('хэмжээ томсгох', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    scaleUpButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        scaleSelectedDevice(scaleStep);
    };
    transformGrid.appendChild(scaleUpButton);

    const utilitySection = document.createElement('div');
    utilitySection.style.cssText = 'margin-top:14px;';
    menuPanelBody.appendChild(utilitySection);

    const utilityLabel = document.createElement('div');
    utilityLabel.textContent = 'Scene';
    utilityLabel.style.cssText = 'margin-bottom:8px; font:600 12px/1.2 system-ui,sans-serif; color:#9be7ff; text-transform:uppercase; letter-spacing:0.08em;';
    utilitySection.appendChild(utilityLabel);

    const utilityGrid = document.createElement('div');
    utilityGrid.style.cssText = 'display:grid; grid-template-columns:1fr; gap:8px;';
    utilitySection.appendChild(utilityGrid);

    clearAllButton = createPanelButton('Бүх төхөөрөмжийг болон холбоосуудыг устгах', 'rgba(255,165,0,0.7)', '#ffa500');
    clearAllButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearPlacedScene();
        updateARStatus();
        updateActionButtonsState();
    };
    utilityGrid.appendChild(clearAllButton);

    document.body.appendChild(menuContainer);
    syncCableTypeButtons();
    updateMenuVisibility();
    updateActionButtonsState();
}

function createPanelButton(label, background, borderColor) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cssText = `padding:11px 10px; min-height:44px; color:#ffffff; border-radius:10px; cursor:pointer; font-size:13px; font-weight:600; background:${background}; border:1px solid ${borderColor}; pointer-events:auto; touch-action:manipulation;`;
    suppressXRSelect(button);
    return button;
}

function createARMenuV2() {
    document.getElementById('ar-menu-container')?.remove();

    // Landscape (хэвтээ) горимд UI-г оновчтой харуулах CSS нэмэх
    const style = document.createElement('style');
    style.textContent = `
        @media screen and (orientation: landscape) and (max-height: 500px) {
            #ar-menu-container { bottom: 6px; max-height: 80vh; width: min(96vw, 650px); }
            #ar-status-panel { top: 6px; left: 6px; padding: 8px 10px; max-width: 45vw; }
        }
    `;
    document.head.appendChild(style);

    const menuContainer = document.createElement('div');
    menuContainer.id = 'ar-menu-container';
    menuContainer.style.cssText = 'position:absolute; bottom:14px; left:50%; transform:translateX(-50%); display:none; flex-direction:column; width:min(94vw, 460px); max-height:min(72vh, 600px); padding:12px; background:rgba(4,12,26,0.92); border:1px solid rgba(0,245,255,0.28); border-radius:18px; z-index:10000; box-shadow:0 18px 40px rgba(0,0,0,0.3); backdrop-filter:blur(12px); pointer-events:auto; touch-action:manipulation; font-family:system-ui,sans-serif;';
    suppressXRSelect(menuContainer);

    const headerRow = document.createElement('div');
    headerRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:10px;';
    menuContainer.appendChild(headerRow);

    const titleWrap = document.createElement('div');
    titleWrap.style.cssText = 'min-width:0;';
    headerRow.appendChild(titleWrap);

    const title = document.createElement('div');
    title.textContent = 'AR Network Panel';
    title.style.cssText = 'font:700 15px/1.2 system-ui,sans-serif; color:#f3fdff;';
    titleWrap.appendChild(title);

    const subtitle = document.createElement('div');
    subtitle.textContent = 'Menu: devices, cable, tools.';
    subtitle.style.cssText = 'margin-top:5px; font:400 12px/1.35 system-ui,sans-serif; color:#92b8c6;';
    titleWrap.appendChild(subtitle);

    menuToggleButton = document.createElement('button');
    menuToggleButton.type = 'button';
    menuToggleButton.textContent = 'Hide';
    menuToggleButton.style.cssText = 'flex:0 0 auto; min-width:74px; padding:10px 12px; background:rgba(10,24,40,0.92); color:#f3fdff; border:1px solid rgba(0,245,255,0.3); border-radius:10px; cursor:pointer; font-size:12px; font-weight:700; pointer-events:auto; touch-action:manipulation;';
    suppressXRSelect(menuToggleButton);
    menuToggleButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        isMenuOpen = !isMenuOpen;
        updateMenuVisibility();
    };
    headerRow.appendChild(menuToggleButton);

    menuPanelBody = document.createElement('div');
    menuPanelBody.style.cssText = 'margin-top:12px; overflow-y:auto; overflow-x:hidden; padding-right:2px;';
    menuContainer.appendChild(menuPanelBody);

    const categoryTabs = document.createElement('div');
    categoryTabs.style.cssText = 'display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; margin-bottom:12px;';
    menuPanelBody.appendChild(categoryTabs);

    const slideViewport = document.createElement('div');
    slideViewport.style.cssText = 'overflow:hidden;';
    menuPanelBody.appendChild(slideViewport);

    menuSlidesTrack = document.createElement('div');
    menuSlidesTrack.style.cssText = 'display:flex; width:300%; transition:transform 0.24s ease;';
    slideViewport.appendChild(menuSlidesTrack);

    const deviceSlide = createMenuSlide();
    const cableSlide = createMenuSlide();
    const toolsSlide = createMenuSlide();
    menuSlidesTrack.append(deviceSlide, cableSlide, toolsSlide);

    menuCategoryButtons = ['Devices', 'Cable', 'Tools'].map((label, index) => {
        const button = createCategoryButton(label, index === 0);
        button.onclick = (event) => {
            event.preventDefault();
            event.stopPropagation();
            setMenuSlide(index);
        };
        categoryTabs.appendChild(button);
        return button;
    });

    const modelSection = createMenuSection('Device Library');
    deviceSlide.appendChild(modelSection);

    const modelGrid = document.createElement('div');
    modelGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;';
    modelSection.appendChild(modelGrid);

    modelButtons = [];
    DEVICE_DEFINITIONS.forEach((definition, index) => {
        const button = createDeviceCard(definition, index);
        modelButtons.push(button);
        modelGrid.appendChild(button);
    });

    const placementSection = createMenuSection('Placement');
    placementSection.style.marginTop = '12px';
    deviceSlide.appendChild(placementSection);

    const placementGrid = document.createElement('div');
    placementGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px;';
    placementSection.appendChild(placementGrid);

    placeButton = createPanelButton('Place Selected', 'rgba(0,180,120,0.45)', 'rgba(0,255,170,0.45)');
    placeButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        placeActiveModel();
    };
    placementGrid.appendChild(placeButton);

    deleteButton = createPanelButton('Delete', 'rgba(255,0,0,0.7)', '#ff0000');
    deleteButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (selectedDevice) deleteDevice(selectedDevice);
    };
    placementGrid.appendChild(deleteButton);

    const cableActionsSection = createMenuSection('Cable Actions');
    cableSlide.appendChild(cableActionsSection);

    const cableActionGrid = document.createElement('div');
    cableActionGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px;';
    cableActionsSection.appendChild(cableActionGrid);

    cableButton = createPanelButton('Cable Tool', 'rgba(38,77,201,0.78)', 'rgba(108,163,255,0.55)');
    cableButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleCableMode();
    };
    cableActionGrid.appendChild(cableButton);

    removeCableButton = createPanelButton('Cable Delete', 'rgba(145,54,54,0.9)', 'rgba(255,129,129,0.5)');
    removeCableButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleRemoveCableMode();
    };
    cableActionGrid.appendChild(removeCableButton);

    const cableTypeSection = createMenuSection('Cable Type');
    cableTypeSection.style.marginTop = '14px';
    cableSlide.appendChild(cableTypeSection);

    const cableTypeGrid = document.createElement('div');
    cableTypeGrid.style.cssText = 'display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px;';
    cableTypeSection.appendChild(cableTypeGrid);

    cableTypeButtons = [];
    ['straight', 'crossover', 'serial'].forEach((type) => {
        const button = createPanelButton(CABLE_TYPE_LABELS[type], 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
        button.onclick = (event) => {
            event.preventDefault();
            event.stopPropagation();
            selectedCableType = type;
            syncCableTypeButtons();
            updateARStatus();
        };
        cableTypeButtons.push(button);
        cableTypeGrid.appendChild(button);
    });

    cableTypeStatus = document.createElement('div');
    cableTypeStatus.style.cssText = 'margin-top:8px; font-size:12px; line-height:1.4; color:#92b8c6;';
    cableTypeSection.appendChild(cableTypeStatus);

    const transformSection = createMenuSection('Rotate And Scale');
    toolsSlide.appendChild(transformSection);

    const transformGrid = document.createElement('div');
    transformGrid.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px;';
    transformSection.appendChild(transformGrid);

    rotateLeftButton = createPanelButton('Rotate Left', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    rotateLeftButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        rotateSelectedDevice(-rotateStep);
    };
    transformGrid.appendChild(rotateLeftButton);

    rotateRightButton = createPanelButton('Rotate Right', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    rotateRightButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        rotateSelectedDevice(rotateStep);
    };
    transformGrid.appendChild(rotateRightButton);

    scaleDownButton = createPanelButton('Scale Down', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    scaleDownButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        scaleSelectedDevice(1 / scaleStep);
    };
    transformGrid.appendChild(scaleDownButton);

    scaleUpButton = createPanelButton('Scale Up', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    scaleUpButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        scaleSelectedDevice(scaleStep);
    };
    transformGrid.appendChild(scaleUpButton);

    const sceneSection = createMenuSection('Scene');
    sceneSection.style.marginTop = '14px';
    toolsSlide.appendChild(sceneSection);

    clearAllButton = createPanelButton('Clear All Devices And Links', 'rgba(255,165,0,0.7)', '#ffa500');
    clearAllButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearPlacedScene();
        updateARStatus();
        updateActionButtonsState();
    };
    sceneSection.appendChild(clearAllButton);

    menuPanelBody.appendChild(createLearningInfoPanel());
    showCableLearningInfo(selectedCableType);

    document.body.appendChild(menuContainer);
    applyDeviceFilter();
    syncModelButtons();
    syncCableTypeButtons();
    updateMenuVisibility();
    updateActionButtonsState();
}

function createMenuSlide() {
    const slide = document.createElement('div');
    slide.style.cssText = 'width:33.333%; flex:0 0 33.333%; padding-right:2px;';
    return slide;
}

function createMenuSection(label) {
    const section = document.createElement('div');
    const heading = document.createElement('div');
    heading.textContent = label;
    heading.style.cssText = 'margin-bottom:8px; font:700 12px/1.2 system-ui,sans-serif; color:#9be7ff; text-transform:uppercase; letter-spacing:0.08em;';
    section.appendChild(heading);
    return section;
}

function createCategoryButton(label, active) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cssText = `padding:10px 8px; min-height:40px; border-radius:10px; cursor:pointer; font-size:12px; font-weight:700; color:${active ? '#001018' : '#d8faff'}; background:${active ? '#00f5ff' : 'rgba(10,24,40,0.92)'}; border:1px solid ${active ? '#00f5ff' : 'rgba(0,245,255,0.3)'}; pointer-events:auto; touch-action:manipulation;`;
    suppressXRSelect(button);
    return button;
}

function createDeviceCard(definition, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.cssText = 'display:grid; grid-template-rows:76px auto auto; gap:7px; align-items:center; min-height:132px; padding:10px; border-radius:12px; border:1px solid rgba(0,245,255,0.3); background:rgba(10,24,40,0.92); color:#fff; cursor:pointer; pointer-events:auto; touch-action:manipulation;';
    suppressXRSelect(button);

    const image = document.createElement('div');
    image.style.cssText = 'height:76px; border-radius:10px; border:1px solid rgba(0,245,255,0.18); background:linear-gradient(145deg, rgba(0,245,255,0.14), rgba(255,107,53,0.08)); display:grid; place-items:center; position:relative; overflow:hidden;';
    image.innerHTML = getDeviceCardIcon(definition.key);
    button.appendChild(image);

    const name = document.createElement('div');
    name.textContent = definition.name;
    name.style.cssText = 'font-size:13px; font-weight:800; color:#f3fdff;';
    button.appendChild(name);

    const type = document.createElement('div');
    type.textContent = definition.type;
    type.style.cssText = 'font-size:11px; color:#92b8c6;';
    button.appendChild(type);

    button.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        activeModelIndex = index;
        syncModelButtons();
        showDeviceLearningInfo(definition.key);
        updateARStatus();
    };

    return button;
}

function createLearningInfoPanel() {
    arLearningInfoPanel = document.createElement('div');
    arLearningInfoPanel.style.cssText = 'margin-top:12px; padding:12px; border-radius:14px; background:linear-gradient(145deg, rgba(0,245,255,0.12), rgba(10,24,40,0.86)); border:1px solid rgba(0,245,255,0.22); color:#d8faff;';

    arLearningInfoTitle = document.createElement('div');
    arLearningInfoTitle.style.cssText = 'font-size:13px; font-weight:800; color:#f3fdff;';
    arLearningInfoPanel.appendChild(arLearningInfoTitle);

    arLearningInfoBody = document.createElement('div');
    arLearningInfoBody.style.cssText = 'margin-top:7px; font-size:12px; line-height:1.45; color:#b9dbe6;';
    arLearningInfoPanel.appendChild(arLearningInfoBody);

    return arLearningInfoPanel;
}

function showCableLearningInfo(type) {
    const info = CABLE_LEARNING_INFO[type];
    if (!info) return;
    setLearningInfo(
        info.title,
        `${info.purpose}<br><strong>Жишээ:</strong> ${info.examples}<br><strong>Урт:</strong> ${CABLE_DISTANCE_LIMITS[type]}m хүртэл. ${info.note}`
    );
}

function showProtocolLearningInfo(protocolKey) {
    const protocol = PROTOCOL_LEARNING_INFO[protocolKey];
    if (!protocol) return;
    const details = protocol.details.join('<br>');
    setLearningInfo(
        protocol.title,
        `${protocol.body}<br><strong>Гол санаа:</strong><br>${details}`
    );
}

function showDeviceLearningInfo(deviceKey) {
    const definition = getDefinitionByKey(deviceKey);
    const deviceType = DEVICE_TYPE_BY_KEY[deviceKey] ?? definition.name.toLowerCase();
    const ports = DEVICE_PORTS[deviceType]?.ports ?? [];
    const portSummary = ports
        .filter((port) => port.type !== 'AC')
        .slice(0, 3)
        .map((port) => `${port.label}: ${getCableName(port.cable)}`)
        .join('<br>');

    setLearningInfo(
        `${definition.name} information`,
        `${DEVICE_LEARNING_INFO[deviceKey] ?? definition.type}<br><strong>Ports:</strong><br>${portSummary || 'Port мэдээлэл олдсонгүй.'}`
    );
}

function setLearningInfo(title, bodyHtml) {
    if (!arLearningInfoTitle || !arLearningInfoBody) return;
    arLearningInfoTitle.textContent = title;
    arLearningInfoBody.innerHTML = bodyHtml;
}

function getCableName(cableKey) {
    return CABLES[cableKey]?.name ?? cableKey ?? 'Unknown cable';
}

function getDeviceCardIcon(key) {
    const stroke = '#9be7ff';
    const accent = '#00d7df';
    const common = `fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
    const svgStyle = 'width:56px;height:56px;filter:drop-shadow(0 0 10px rgba(0,245,255,0.22));';
    const icons = {
        m_router: `<svg viewBox="0 0 64 64" style="${svgStyle}"><rect x="12" y="30" width="40" height="16" rx="4" ${common}/><path d="M20 30v-8M44 30v-8M23 20c5-5 13-5 18 0M20 40h4M30 40h4M40 40h4" ${common} stroke="${accent}"/></svg>`,
        m_switch: `<svg viewBox="0 0 64 64" style="${svgStyle}"><rect x="10" y="24" width="44" height="22" rx="5" ${common}/><path d="M18 33h5M29 33h5M40 33h5M18 39h5M29 39h5M40 39h5" ${common} stroke="${accent}"/></svg>`,
        m_server: `<svg viewBox="0 0 64 64" style="${svgStyle}"><rect x="18" y="10" width="28" height="44" rx="5" ${common}/><path d="M24 20h16M24 29h16M24 38h16" ${common}/><circle cx="39" cy="47" r="2.5" fill="${accent}"/><circle cx="31" cy="47" r="2.5" fill="${stroke}"/></svg>`,
        m_pc: `<svg viewBox="0 0 64 64" style="${svgStyle}"><rect x="12" y="13" width="40" height="30" rx="4" ${common}/><path d="M26 50h12M32 43v7" ${common} stroke="${accent}"/></svg>`,
        m_firewall: `<svg viewBox="0 0 64 64" style="${svgStyle}"><path d="M16 48V28h32v20M16 34h32M16 41h32M24 28v20M40 28v20" ${common}/><path d="M26 25c-2-8 8-10 6-18 7 5 12 11 7 18 4-2 7 2 7 7H18c0-5 4-8 8-7Z" ${common} stroke="${accent}"/></svg>`,
    };
    return icons[key] ?? `<svg viewBox="0 0 64 64" style="${svgStyle}"><rect x="16" y="16" width="32" height="32" rx="6" ${common}/></svg>`;
}

function setMenuSlide(index) {
    if (menuSlidesTrack) menuSlidesTrack.style.transform = `translateX(-${index * 33.333}%)`;
    menuCategoryButtons.forEach((button, buttonIndex) => {
        const active = buttonIndex === index;
        button.style.background = active ? '#00f5ff' : 'rgba(10,24,40,0.92)';
        button.style.borderColor = active ? '#00f5ff' : 'rgba(0,245,255,0.3)';
        button.style.color = active ? '#001018' : '#d8faff';
    });
}

function syncModelButtons() {
    modelButtons.forEach((button, index) => {
        const active = index === activeModelIndex;
        button.style.background = active ? 'rgba(0,245,255,0.18)' : 'rgba(10,24,40,0.92)';
        button.style.borderColor = active ? '#00f5ff' : 'rgba(0,245,255,0.3)';
        button.style.boxShadow = active ? '0 0 0 1px rgba(0,245,255,0.4), 0 12px 24px rgba(0,245,255,0.08)' : 'none';
    });
}

function applyDeviceFilter() {
    const allowedKeys = activeModeConfig?.deviceFilterKeys ?? null;
    const allowedIndexes = allowedKeys
        ? DEVICE_DEFINITIONS
            .map((definition, index) => allowedKeys.includes(definition.key) ? index : -1)
            .filter((index) => index >= 0)
        : DEVICE_DEFINITIONS.map((_, index) => index);

    modelButtons.forEach((button, index) => {
        button.style.display = allowedIndexes.includes(index) ? 'grid' : 'none';
    });

    if (!allowedIndexes.includes(activeModelIndex)) {
        activeModelIndex = allowedIndexes[0] ?? 0;
    }

    syncModelButtons();
}

function createARStatusPanel() {
    document.getElementById('ar-status-panel')?.remove();

    arStatusPanel = document.createElement('div');
    arStatusPanel.id = 'ar-status-panel';
    arStatusPanel.style.cssText = 'position:absolute; top:18px; left:18px; width:min(52vw, 380px); max-width:calc(100vw - 160px); padding:12px 14px; display:none; background:rgba(4,12,26,0.88); color:#ffffff; border:1px solid rgba(0,245,255,0.35); border-radius:14px; z-index:10010; font-family:system-ui,sans-serif; box-shadow:0 14px 30px rgba(0,0,0,0.28); backdrop-filter:blur(10px); pointer-events:none;';

    arStatusText = document.createElement('div');
    arStatusText.style.cssText = 'font-size:13px; line-height:1.45; color:#d8faff;';

    arSelectionText = document.createElement('div');
    arSelectionText.style.cssText = 'margin-top:8px; font-size:12px; line-height:1.35; color:#9be7ff;';

    arStatusPanel.appendChild(arStatusText);
    arStatusPanel.appendChild(arSelectionText);
    document.body.appendChild(arStatusPanel);

    updateARStatus();
}

function createConfigModal() {
    document.getElementById('ar-config-modal')?.remove();

    configModal = document.createElement('div');
    configModal.id = 'ar-config-modal';
    configModal.style.cssText = 'position:absolute; inset:0; display:none; align-items:center; justify-content:center; padding:18px; background:rgba(1,8,17,0.48); z-index:10030; pointer-events:auto;';
    suppressXRSelect(configModal);

    const card = document.createElement('div');
    card.style.cssText = 'width:min(92vw, 360px); padding:16px; background:rgba(4,12,26,0.96); border:1px solid rgba(0,245,255,0.28); border-radius:18px; box-shadow:0 24px 44px rgba(0,0,0,0.35); color:#ffffff; font-family:system-ui,sans-serif;';
    suppressXRSelect(card);
    configModal.appendChild(card);

    const header = document.createElement('div');
    header.style.cssText = 'display:flex; align-items:flex-start; justify-content:space-between; gap:12px;';
    card.appendChild(header);

    const headingWrap = document.createElement('div');
    header.appendChild(headingWrap);

    const heading = document.createElement('div');
    heading.textContent = 'Device Configuration';
    heading.style.cssText = 'font-size:16px; font-weight:700; color:#f4fdff;';
    headingWrap.appendChild(heading);

    configDeviceLabel = document.createElement('div');
    configDeviceLabel.style.cssText = 'margin-top:4px; font-size:12px; color:#9be7ff;';
    headingWrap.appendChild(configDeviceLabel);

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Close';
    closeButton.style.cssText = 'padding:8px 10px; background:rgba(10,24,40,0.92); color:#f3fdff; border:1px solid rgba(0,245,255,0.3); border-radius:10px; cursor:pointer;';
    suppressXRSelect(closeButton);
    closeButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeConfigModal();
    };
    header.appendChild(closeButton);

    const form = document.createElement('div');
    form.style.cssText = 'display:grid; gap:12px; margin-top:16px;';
    card.appendChild(form);

    const hostnameField = createConfigField('Hostname');
    configHostnameInput = hostnameField.input;
    form.appendChild(hostnameField.wrapper);

    const ipField = createConfigField('IP Address');
    configIpInput = ipField.input;
    form.appendChild(ipField.wrapper);

    const statusField = document.createElement('label');
    statusField.style.cssText = 'display:grid; gap:6px; font-size:12px; color:#9be7ff;';
    statusField.textContent = 'Status';
    configStatusSelect = document.createElement('select');
    configStatusSelect.innerHTML = '<option value="Online">Online</option><option value="Offline">Offline</option><option value="Maintenance">Maintenance</option>';
    configStatusSelect.style.cssText = 'padding:11px 12px; background:rgba(10,24,40,0.9); color:#ffffff; border:1px solid rgba(0,245,255,0.28); border-radius:10px; outline:none;';
    suppressXRSelect(configStatusSelect);
    statusField.appendChild(configStatusSelect);
    form.appendChild(statusField);

    configDetailsBox = document.createElement('div');
    configDetailsBox.style.cssText = 'display:grid; gap:8px; padding:11px; border-radius:12px; background:rgba(10,24,40,0.66); border:1px solid rgba(0,245,255,0.16); font-size:12px; line-height:1.45; color:#b9dbe6;';
    form.appendChild(configDetailsBox);

    const helper = document.createElement('div');
    helper.textContent = 'Tap Save to update the placed device.';
    helper.style.cssText = 'font-size:12px; line-height:1.45; color:#92b8c6;';
    form.appendChild(helper);

    const footer = document.createElement('div');
    footer.style.cssText = 'display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; margin-top:8px;';
    form.appendChild(footer);

    const cancelButton = createPanelButton('цуцлах', 'rgba(37,53,77,0.95)', 'rgba(120,196,255,0.35)');
    cancelButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeConfigModal();
    };
    footer.appendChild(cancelButton);

    const saveButton = createPanelButton('Хадгалах', 'rgba(0,180,120,0.78)', 'rgba(0,255,170,0.45)');
    saveButton.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        saveConfigModal();
    };
    footer.appendChild(saveButton);

    document.body.appendChild(configModal);
}

function createConfigField(labelText) {
    const wrapper = document.createElement('label');
    wrapper.style.cssText = 'display:grid; gap:6px; font-size:12px; color:#9be7ff;';
    wrapper.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'text';
    input.style.cssText = 'padding:11px 12px; background:rgba(10,24,40,0.9); color:#ffffff; border:1px solid rgba(0,245,255,0.28); border-radius:10px; outline:none;';
    suppressXRSelect(input);
    wrapper.appendChild(input);

    return { wrapper, input };
}

function bindCanvasInteractions() {
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', (event) => {
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        
        if (activePointers.size === 1) {
        tapStart.set(event.clientX, event.clientY);
        lastPointer.set(event.clientX, event.clientY);
        introDragMoved = false;
        introDragDevice = arExperienceMode === 'intro' ? pickIntroDevice(event.clientX, event.clientY) : null;
        if (introDragDevice) captureCanvasPointer(canvas, event.pointerId);
        } else if (activePointers.size === 2 && introDragDevice) {
            const points = Array.from(activePointers.values());
            lastPinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        }
    });

    canvas.addEventListener('pointermove', (event) => {
        if (!introDragDevice) return;
        
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        
        if (activePointers.size === 1) {
            event.preventDefault();
            const deltaX = event.clientX - lastPointer.x;
            const deltaY = event.clientY - lastPointer.y;
            if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) introDragMoved = true;

            // Horizontal rotation (Y-axis)
            introDragDevice.rotation.y += deltaX * introRotateSensitivity;
            
            // Vertical rotation (X-axis) with limits to prevent flipping
            const maxTilt = Math.PI * 0.4; // 72 degrees max tilt
            introDragDevice.rotation.x = Math.max(-maxTilt, Math.min(maxTilt, introDragDevice.rotation.x + deltaY * introRotateSensitivity));
            
            lastPointer.set(event.clientX, event.clientY);
        } else if (activePointers.size === 2) {
            event.preventDefault();
            const points = Array.from(activePointers.values());
            const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
            
            if (lastPinchDistance > 0) {
                const ratio = distance / lastPinchDistance;
                const nextScale = THREE.MathUtils.clamp(introDragDevice.scale.x * ratio, minScale, maxScale);
                introDragDevice.scale.setScalar(nextScale);
                introDragMoved = true;
            }
            lastPinchDistance = distance;
        }
    });

    canvas.addEventListener('pointerup', (event) => {
        activePointers.delete(event.pointerId);
        if (activePointers.size < 2) lastPinchDistance = 0;

        if (!session || !renderer.xr.isPresenting) return;

        const moved = tapStart.distanceTo(new THREE.Vector2(event.clientX, event.clientY));
        if (introDragDevice && (introDragMoved || moved > pointerTapThreshold)) {
            releaseCanvasPointer(canvas, event.pointerId);
            introDragDevice = null;
            return;
        }

        releaseCanvasPointer(canvas, event.pointerId);
        introDragDevice = null;
        if (moved > pointerTapThreshold) return;

        handleCanvasTap(event.clientX, event.clientY);
    });

    canvas.addEventListener('pointercancel', (event) => {
        activePointers.delete(event.pointerId);
        if (activePointers.size < 2) lastPinchDistance = 0;

        releaseCanvasPointer(canvas, event.pointerId);
        introDragDevice = null;
        introDragMoved = false;
    });
}

function captureCanvasPointer(canvas, pointerId) {
    try {
        canvas.setPointerCapture?.(pointerId);
    } catch {
        // Some WebXR browsers reject pointer capture; drag still works without it.
    }
}

function releaseCanvasPointer(canvas, pointerId) {
    try {
        canvas.releasePointerCapture?.(pointerId);
    } catch {
        // Ignore if the pointer was already released by the browser.
    }
}

function renderAR(_timestamp, frame) {
    if (frame) {
        const results = imageTrackingActive ? frame.getImageTrackingResults?.() ?? [] : [];
        const markerResults = results.filter((result) =>
            result.trackingState === 'tracked' && trackedImageMeta[result.index]?.key === 'all'
        );
        const introResults = results.filter((result) =>
            result.trackingState === 'tracked' && trackedImageMeta[result.index]?.key !== 'all'
        );
        isImageTracked = arExperienceMode === 'intro' ? introResults.length > 0 : markerResults.length > 0;

        if (isImageTracked) {
            indicator.visible = false;

            if (arExperienceMode === 'intro') {
                updateIntroTrackedCards(introResults, frame);
            } else {
                updateMarkerTrackedScene(markerResults, frame);
            }
        } else {
            markerAnchor.visible = false;
            introCardAnchors.forEach((anchor) => {
                anchor.visible = false;
            });
            introCardModels.forEach((model) => {
                model.visible = false;
            });
            deviceMeshes.forEach((mesh) => {
                mesh.visible = false;
            });

            if (session) {
                hitTest(session, frame, indicator, renderer);
            }
        }
    }

    updateCableLinks();
    updateARStatus();
    updateActionButtonsState();
    renderer.render(scene, camera);
}

function updateMarkerTrackedScene(results, frame) {
    const result = results[0];
    if (!result) return;

    const pose = frame.getPose(result.imageSpace, renderer.xr.getReferenceSpace());
    if (!pose) return;

    imageTracker.updateTrackedObject(markerAnchor, pose);
    markerAnchor.visible = true;
    deviceMeshes.forEach((mesh) => {
        mesh.visible = true;
    });
}

function updateIntroTrackedCards(results, frame) {
    introCardAnchors.forEach((anchor) => {
        anchor.visible = false;
        anchor.children.forEach((child) => {
            child.visible = false;
        });
    });

    results.forEach((result) => {
        const pose = frame.getPose(result.imageSpace, renderer.xr.getReferenceSpace());
        const meta = trackedImageMeta[result.index];
        const anchor = meta ? introCardAnchors.get(meta.key) : null;
        if (!pose || !anchor) return;

        anchor.matrix.fromArray(pose.transform.matrix);
        anchor.matrix.decompose(anchor.position, anchor.quaternion, anchor.scale);
        anchor.visible = true;
        anchor.children.forEach((child) => {
            child.visible = true;
        });
    });
}

function handleCanvasTap(clientX, clientY) {
    if (arExperienceMode === 'intro') {
        const portHit = pickIntroPort(clientX, clientY);
        if (portHit) {
            const introDevice = getIntroRootModel(portHit);
            const infoKey = introDevice?.userData.introKey ?? portHit.userData.introKey;
            const info = DEVICE_INFO[infoKey];
            if (info && introDevice) showPortPanel(info, introDevice, portHit.userData.port, clientX, clientY);
            return;
        }

        const introDevice = pickIntroDevice(clientX, clientY);
        if (introDevice) {
            const infoKey = introDevice.userData.introKey ?? introDevice.userData.key;
            const info = DEVICE_INFO[infoKey];
            if (info) showPanel(info, introDevice, clientX, clientY);
        } else {
            document.getElementById('popup').style.display = 'none';
        }
        return;
    }

    const targetDevice = pickPlacedDevice(clientX, clientY);

    if (!targetDevice) {
        if (linkModeActive) linkStartDevice = null;
        if (removeLinkModeActive) removeLinkStartDevice = null;
        selectPlacedDevice(null);
        closeConfigModal();
        updateARStatus();
        return;
    }

    selectPlacedDevice(targetDevice);

    if (linkModeActive) {
        handleCableSelection(targetDevice);
        return;
    }

    if (removeLinkModeActive) {
        handleCableRemovalSelection(targetDevice);
        return;
    }

    openConfigModal(targetDevice);
}

function pickIntroPort(clientX, clientY) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointerNdc.set(
        ((clientX - bounds.left) / bounds.width) * 2 - 1,
        -((clientY - bounds.top) / bounds.height) * 2 + 1
    );

    raycaster.setFromCamera(pointerNdc, camera);
    const portMarkers = [];
    introCardModels.forEach((model) => {
        if (!model.visible || !model.parent?.visible) return;
        model.traverse((child) => {
            if (child.userData?.isIntroPort) portMarkers.push(child);
        });
    });

    const intersections = raycaster.intersectObjects(portMarkers, false);
    return intersections[0]?.object ?? null;
}

function pickIntroDevice(clientX, clientY) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointerNdc.set(
        ((clientX - bounds.left) / bounds.width) * 2 - 1,
        -((clientY - bounds.top) / bounds.height) * 2 + 1
    );

    raycaster.setFromCamera(pointerNdc, camera);
    const visibleIntroModels = introCardModels.filter((model) =>
        model.visible &&
        model.parent?.visible &&
        model.userData?.introKey
    );
    const intersections = raycaster.intersectObjects(visibleIntroModels, true);
    if (intersections.length === 0) return null;

    let current = intersections[0].object;
    while (current) {
        if (current.userData?.introKey && introCardModels.includes(current)) return current;
        current = current.parent;
    }
    return null;
}

function getIntroRootModel(object) {
    let current = object;
    while (current) {
        if (current.userData?.introKey && introCardModels.includes(current)) return current;
        current = current.parent;
    }
    return null;
}

function pickPlacedDevice(clientX, clientY) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointerNdc.set(
        ((clientX - bounds.left) / bounds.width) * 2 - 1,
        -((clientY - bounds.top) / bounds.height) * 2 + 1
    );

    raycaster.setFromCamera(pointerNdc, camera);
    const intersections = raycaster.intersectObjects(placedDevices, true);
    if (intersections.length === 0) return null;
    return getRootModel(intersections[0].object);
}

function placeActiveModel() {
    if (!indicator?.visible) return;

    const device = modelLoader.getClone(activeModelIndex);
    if (!device) return;

    preparePlacedDevice(device, activeModelIndex);
    onSelect(indicator, device);
    applyPlacementScale(device, activeModelIndex);
    scene.add(device);

    placedDevices.push(device);
    selectPlacedDevice(device);
    closeConfigModal();
    updateARStatus();
    updateActionButtonsState();
}

function preparePlacedDevice(device, modelIndex) {
    cloneMaterials(device);

    const definition = DEVICE_DEFINITIONS[modelIndex] ?? DEVICE_DEFINITIONS[0];
    const typeSequence = getNextTypeSequence(definition.key);
    device.userData.key = definition.key;
    device.userData.deviceType = DEVICE_TYPE_BY_KEY[definition.key] ?? definition.name.toLowerCase();
    device.userData.deviceId = nextDeviceId++;
    device.userData.label = activeModeConfig?.labelMode === 'type-sequence'
        ? `${definition.name}_${typeSequence}`
        : `${definition.name} ${device.userData.deviceId}`;
    device.userData.config = {
        hostname: activeModeConfig?.labelMode === 'type-sequence'
            ? device.userData.label
            : `${definition.defaultHostname}-${String(device.userData.deviceId).padStart(2, '0')}`,
        ipAddress: definition.defaultIp === 'N/A' ? 'N/A' : incrementIp(definition.defaultIp, device.userData.deviceId - 1),
        status: 'Offline',
        type: definition.type,
    };

    device.traverse((child) => {
        child.userData.deviceKey = device.userData.key;
        child.userData.deviceType = device.userData.deviceType;
    });
}

function getNextTypeSequence(deviceKey) {
    const deviceType = DEVICE_TYPE_BY_KEY[deviceKey] ?? deviceKey;
    return placedDevices.filter((device) => {
        const key = device.userData?.key ?? device.userData?.deviceKey;
        return (DEVICE_TYPE_BY_KEY[key] ?? key) === deviceType;
    }).length + 1;
}

function cloneMaterials(root) {
    root.traverse((child) => {
        if (!child.isMesh || !child.material) return;

        if (Array.isArray(child.material)) {
            child.material = child.material.map((material) => material.clone());
            return;
        }

        child.material = child.material.clone();
    });
}

function incrementIp(baseIp, offset) {
    const parts = baseIp.split('.').map((part) => Number(part));
    if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return baseIp;
    parts[3] = Math.min(254, parts[3] + offset);
    return parts.join('.');
}

function toggleCableMode() {
    linkModeActive = !linkModeActive;
    if (linkModeActive) {
        removeLinkModeActive = false;
        removeLinkStartDevice = null;
    }
    linkStartDevice = null;
    clearCableFeedback();
    closeConfigModal();
    updateARStatus();
    updateActionButtonsState();
}

function toggleRemoveCableMode() {
    removeLinkModeActive = !removeLinkModeActive;
    if (removeLinkModeActive) {
        linkModeActive = false;
        linkStartDevice = null;
    }
    removeLinkStartDevice = null;
    clearCableFeedback();
    closeConfigModal();
    updateARStatus();
    updateActionButtonsState();
}

function handleCableSelection(device) {
    if (!linkStartDevice) {
        linkStartDevice = device;
        clearCableFeedback();
        updateARStatus();
        return;
    }

    if (linkStartDevice === device) {
        linkStartDevice = null;
        clearCableFeedback();
        updateARStatus();
        return;
    }

    createCableLink(linkStartDevice, device);
    linkStartDevice = device;
    updateARStatus();
    updateActionButtonsState();
}

function handleCableRemovalSelection(device) {
    if (!removeLinkStartDevice) {
        removeLinkStartDevice = device;
        clearCableFeedback();
        updateARStatus();
        return;
    }

    if (removeLinkStartDevice === device) {
        removeLinkStartDevice = null;
        clearCableFeedback();
        updateARStatus();
        return;
    }

    removeCableLink(removeLinkStartDevice, device);
    removeLinkStartDevice = null;
    removeLinkModeActive = false;
    updateARStatus();
    updateActionButtonsState();
}

function createCableLink(fromDevice, toDevice) {
    const fromId = fromDevice.userData.deviceId;
    const toId = toDevice.userData.deviceId;
    const existing = cableLinks.find((link) =>
        sameEndpoints(link.from.userData.deviceId, link.to.userData.deviceId, fromId, toId)
    );
    if (existing) {
        setCableFeedback('Эдгээр төхөөрөмжүүд аль хэдийн холбогдсон байна.', 'error');
        return;
    }

    const validation = validatePhysicalCableLink(fromDevice, toDevice, selectedCableType);
    getDeviceAnchorPoint(fromDevice, linkStartPoint);
    getDeviceAnchorPoint(toDevice, linkEndPoint);
    const distance = linkStartPoint.distanceTo(linkEndPoint);
    const maxDistance = CABLE_DISTANCE_LIMITS[selectedCableType] ?? 1.5;

    if (distance > maxDistance) {
        setCableFeedback(`Кабель хэт урт байна. ${CABLE_TYPE_LABELS[selectedCableType]} хамгийн ихдээ ${maxDistance}m, одоогийн зай ${distance.toFixed(2)}m.`, 'error');
        return;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([
            linkStartPoint.x, linkStartPoint.y, linkStartPoint.z,
            linkEndPoint.x, linkEndPoint.y, linkEndPoint.z,
        ], 3)
    );
    const material = new THREE.LineBasicMaterial({
        color: validation.isValid ? CABLE_TYPE_COLORS[selectedCableType] : CABLE_TYPE_COLORS.invalid,
        transparent: true,
        opacity: 0.95,
    });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    scene.add(line);

    cableLinks.push({
        id: `link-${fromId}-${toId}`,
        from: fromDevice,
        to: toDevice,
        line,
        cableType: selectedCableType,
        isValid: validation.isValid,
        maxDistance,
    });

    setCableFeedback(validation.message, validation.isValid ? 'success' : 'error');
    updateCableLinks();
}

function removeCableLink(fromDevice, toDevice) {
    const fromId = fromDevice.userData.deviceId;
    const toId = toDevice.userData.deviceId;
    const index = cableLinks.findIndex((link) =>
        sameEndpoints(link.from.userData.deviceId, link.to.userData.deviceId, fromId, toId)
    );

    if (index === -1) {
        setCableFeedback('Сонгосон хоёр төхөөрөмжийн хооронд кабель олдсонгүй.', 'error');
        return;
    }

    const [link] = cableLinks.splice(index, 1);
    disposeLink(link);
    setCableFeedback('Кабелийн холболт амжилттай устгагдлаа.', 'success');
}

function sameEndpoints(aFrom, aTo, bFrom, bTo) {
    return (aFrom === bFrom && aTo === bTo) || (aFrom === bTo && aTo === bFrom);
}

function updateCableLinks() {
    for (let index = cableLinks.length - 1; index >= 0; index--) {
        const link = cableLinks[index];
        if (!link.from.parent || !link.to.parent) continue;

        getDeviceAnchorPoint(link.from, linkStartPoint);
        getDeviceAnchorPoint(link.to, linkEndPoint);
        const distance = linkStartPoint.distanceTo(linkEndPoint);
        const maxDistance = link.maxDistance ?? CABLE_DISTANCE_LIMITS[link.cableType] ?? 1.5;

        if (distance > maxDistance) {
            cableLinks.splice(index, 1);
            disposeLink(link);
            setCableFeedback(`Кабель хэт холдсон тул саллаа. ${CABLE_TYPE_LABELS[link.cableType]} limit: ${maxDistance}m.`, 'error');
            continue;
        }

        const positions = link.line.geometry.attributes.position.array;
        positions[0] = linkStartPoint.x;
        positions[1] = linkStartPoint.y;
        positions[2] = linkStartPoint.z;
        positions[3] = linkEndPoint.x;
        positions[4] = linkEndPoint.y;
        positions[5] = linkEndPoint.z;
        link.line.geometry.attributes.position.needsUpdate = true;
        link.line.geometry.computeBoundingSphere();
    }
}

function getDeviceAnchorPoint(device, target) {
    worldBox.setFromObject(device);
    if (worldBox.isEmpty()) {
        device.getWorldPosition(target);
        return target;
    }

    worldBox.getCenter(target);
    target.y = worldBox.max.y - (worldBox.max.y - worldBox.min.y) * 0.2;
    return target;
}

function selectPlacedDevice(device) {
    if (selectedDevice === device) return;

    if (selectedDevice) applyHighlight(selectedDevice, false);
    selectedDevice = device;
    if (selectedDevice) applyHighlight(selectedDevice, true);

    updateARStatus();
    updateActionButtonsState();
}

function rotateSelectedDevice(deltaY) {
    if (!selectedDevice) return;
    selectedDevice.rotation.y += deltaY;
    updateARStatus();
}

function scaleSelectedDevice(multiplier) {
    if (!selectedDevice) return;

    const nextScale = THREE.MathUtils.clamp(selectedDevice.scale.x * multiplier, minScale, maxScale);
    selectedDevice.scale.setScalar(nextScale);
    updateARStatus();
}

function deleteDevice(device) {
    removeCableLinksForDevice(device);
    closeConfigModal();

    if (linkStartDevice === device) linkStartDevice = null;
    if (removeLinkStartDevice === device) removeLinkStartDevice = null;
    if (selectedDevice === device) selectPlacedDevice(null);

    device.removeFromParent();
    placedDevices = placedDevices.filter((item) => item !== device);
    updateARStatus();
    updateActionButtonsState();
}

function removeCableLinksForDevice(device) {
    const nextLinks = [];

    cableLinks.forEach((link) => {
        if (link.from === device || link.to === device) {
            disposeLink(link);
            return;
        }

        nextLinks.push(link);
    });

    cableLinks = nextLinks;
}

function clearPlacedScene() {
    closeConfigModal();
    if (selectedDevice) applyHighlight(selectedDevice, false);

    placedDevices.forEach((device) => device.removeFromParent());
    cableLinks.forEach(disposeLink);

    placedDevices = [];
    cableLinks = [];
    selectedDevice = null;
    linkStartDevice = null;
    linkModeActive = false;
    removeLinkStartDevice = null;
    removeLinkModeActive = false;
    nextDeviceId = 1;
}

function disposeLink(link) {
    link.line.removeFromParent();
    link.line.geometry.dispose();
    link.line.material.dispose();
}

function openConfigModal(device) {
    if (!configModal) return;

    modalDevice = device;
    const definition = getDefinitionByKey(device.userData.key);
    const config = device.userData.config ?? {};

    configDeviceLabel.textContent = `${definition.name} | ${config.type ?? definition.type}`;
    configHostnameInput.value = config.hostname ?? '';
    configIpInput.value = config.ipAddress ?? '';
    configStatusSelect.value = config.status ?? 'Off';

    if (configDetailsBox) {
        const info = DEVICE_INFO[definition.key];
        const protocols = definition.protocols ?? [];
        const details = info?.info ?? [];
        configDetailsBox.innerHTML = `
            <div style="font-size:11px;color:#9be7ff;text-transform:uppercase;letter-spacing:0.08em;font-weight:700;">Protocols</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">${protocols.map((protocol) => `<span style="padding:5px 7px;border-radius:999px;background:rgba(0,245,255,0.10);border:1px solid rgba(0,245,255,0.22);color:#d8faff;">${protocol}</span>`).join('')}</div>
            <div style="font-size:11px;color:#9be7ff;text-transform:uppercase;letter-spacing:0.08em;font-weight:700;margin-top:4px;">Information</div>
            <ul style="margin:0 0 0 16px;padding:0;">${details.slice(0, 5).map((item) => `<li style="margin:4px 0;">${item}</li>`).join('')}</ul>
        `;
    }

    configModal.style.display = 'flex';
    updateARStatus();
}

function closeConfigModal() {
    modalDevice = null;
    if (configModal) configModal.style.display = 'none';
    updateARStatus();
}

function saveConfigModal() {
    if (!modalDevice) return;

    modalDevice.userData.config = {
        ...modalDevice.userData.config,
        hostname: configHostnameInput.value.trim() || modalDevice.userData.config.hostname,
        ipAddress: configIpInput.value.trim() || modalDevice.userData.config.ipAddress,
        status: configStatusSelect.value,
    };

    updateARStatus();
    closeConfigModal();
}

function resetInteractionState() {
    linkModeActive = false;
    linkStartDevice = null;
    removeLinkModeActive = false;
    removeLinkStartDevice = null;
    if (selectedDevice) {
        applyHighlight(selectedDevice, false);
        selectedDevice = null;
    }
}

function applyPlacementScale(model, modelIndex) {
    const scale = AR_MODEL_SCALES[modelIndex] ?? 0.08;
    placementScale.setScalar(scale);
    model.scale.copy(placementScale);
}

function syncCableTypeButtons() {
    cableTypeButtons.forEach((button, index) => {
        const type = ['straight', 'crossover', 'serial'][index];
        const active = type === selectedCableType;
        button.style.background = active ? 'rgba(0,132,255,0.9)' : 'rgba(37,53,77,0.95)';
        button.style.borderColor = active ? '#8fd3ff' : 'rgba(120,196,255,0.35)';
        button.style.color = active ? '#ffffff' : '#d8faff';
    });

    if (cableTypeStatus) {
        cableTypeStatus.textContent = `Sel
        ected cable: ${CABLE_TYPE_LABELS[selectedCableType]}.`;
    }
}

function clearCableFeedback() {
    cableFeedback = '';
    cableFeedbackTone = 'info';
}

function setCableFeedback(message, tone = 'info') {
    cableFeedback = message;
    cableFeedbackTone = tone;
}

function validatePhysicalCableLink(fromDevice, toDevice, cableType) {
    const fromType = normalizeDeviceType(fromDevice);
    const toType = normalizeDeviceType(toDevice);
    const pairKey = getPhysicalPairKey(fromType, toType);
    const rule = PHYSICAL_CABLE_RULES[pairKey] ?? null;
    const allowedCableTypes = Array.isArray(rule) ? rule : (rule ? [rule] : []);
    const fromName = getDeviceDisplayName(fromDevice);
    const toName = getDeviceDisplayName(toDevice);

    if (allowedCableTypes.length === 0) {
        return {
            isValid: false,
            expectedCableType: null,
            message: `Буруу холбогдлоо. ${fromName} болон ${toName} хооронд ийм төрлийн физик холболт дэмжигдэхгүй.`,
        };
    }

    const isValid = allowedCableTypes.includes(cableType);
    if (!isValid) {
        const expectedLabel = allowedCableTypes.map((type) => CABLE_TYPE_LABELS[type]).join(' эсвэл ');
        return {
            isValid: false,
            expectedCableType: rule,
            message: `Буруу холбогдлоо. ${fromType.toUpperCase()} - ${toType.toUpperCase()} хооронд ${expectedLabel} кабель ашиглана.`,
        };
    }

    return {
        isValid: true,
        expectedCableType: rule,
        message: `Амжилттай холбогдлоо. ${fromName} -> ${toName} (${CABLE_TYPE_LABELS[cableType]}).`,
    };
}

function getPhysicalPairKey(leftType, rightType) {
    return [leftType, rightType].sort().join(':');
}

function normalizeDeviceType(device) {
    const explicitType = resolveCanonicalDeviceType(device?.userData?.deviceType);
    if (explicitType) return explicitType;

    if (device?.userData?.deviceKey && DEVICE_TYPE_BY_KEY[device.userData.deviceKey]) {
        return DEVICE_TYPE_BY_KEY[device.userData.deviceKey];
    }
    if (device?.userData?.key && DEVICE_TYPE_BY_KEY[device.userData.key]) {
        return DEVICE_TYPE_BY_KEY[device.userData.key];
    }

    const hostname = device?.userData?.config?.hostname?.toUpperCase?.() ?? '';
    if (hostname.startsWith('SW-')) return 'switch';
    if (hostname.startsWith('PC-')) return 'pc';
    if (hostname.startsWith('RTR-')) return 'router';
    if (hostname.startsWith('SRV-')) return 'server';
    if (hostname.startsWith('FW-')) return 'firewall';

    const definition = getDefinitionByKey(device?.userData?.key);
    return resolveCanonicalDeviceType(definition?.name) || 'router';
}

function resolveCanonicalDeviceType(value) {
    if (!value) return null;
    const normalized = String(value).trim().toLowerCase();
    return DEVICE_TYPE_ALIASES[normalized] ?? null;
}

function updateARStatus() {
    if (!arStatusText || !arSelectionText) return;

    if (arExperienceMode === 'intro') {
        return;
    }

    const activeName = DEVICE_DEFINITIONS[activeModelIndex]?.name ?? 'Device';
    const modeTitle = activeModeConfig?.title;
    let message = `Selected for placement: ${activeName}.`;

    if (modalDevice) {
        message = `Editing configuration for ${getDeviceDisplayName(modalDevice)}.`;
    } else if (linkModeActive && !linkStartDevice) {
        message = 'Cable tool active. Tap the first placed device.';
    } else if (linkModeActive && linkStartDevice) {
        message = `Cable tool active. Tap a second device to link with ${getDeviceDisplayName(linkStartDevice)}.`;
    } else if (removeLinkModeActive && !removeLinkStartDevice) {
        message = 'Cable delete active. Tap the first device of the cable you want to remove.';
    } else if (removeLinkModeActive && removeLinkStartDevice) {
        message = `Cable delete active. Tap the second device connected to ${getDeviceDisplayName(removeLinkStartDevice)}.`;
    } else if (selectedDevice) {
        const config = selectedDevice.userData.config ?? {};
        message = `${getDeviceDisplayName(selectedDevice)} selected. IP ${config.ipAddress ?? '-'} | Status ${config.status ?? 'Unknown'}.`;
    } else if (indicator?.visible) {
        message = `Гадаргуу илэрсэн. Press Place Selected to place ${activeName}.`;
    } else if (isImageTracked) {
        message = 'Marker tracked. The demo scene is anchored to the image target.';
    } else if (session && !imageTrackingSupported) {
        message = 'Image tracking is unavailable on this device. Hit-test placement remains active.';
    } else if (session) {
        message = 'Хавтгай гадаргуу дээр тэмдэглэгээ илэртэл утасаа зөөлхөн хөдөлгөнө үү.';
    }

    if (cableFeedback) {
        message = cableFeedback;
    }

    if (activeModeConfig?.taskBar) {
        renderModeTaskBar(activeModeConfig.taskBar, message);
        return;
    }
    arStatusPanel.style.pointerEvents = 'none';

    arStatusPanel.style.width = 'min(52vw, 380px)';
    arStatusPanel.style.maxWidth = 'calc(100vw - 160px)';
    arStatusText.textContent = message;
    arStatusText.style.color = cableFeedbackTone === 'error'
        ? '#ff9b9b'
        : cableFeedbackTone === 'success'
            ? '#93ffd8'
            : '#d8faff';
    arSelectionText.textContent = `${modeTitle ? `${modeTitle} | ` : ''}Placed devices: ${placedDevices.length} | Links: ${cableLinks.length} | Cable: ${CABLE_TYPE_LABELS[selectedCableType]} | Selected: ${selectedDevice ? getDeviceDisplayName(selectedDevice) : 'None'}`;
}

function renderModeTaskBar(taskBar, currentMessage) {
    arStatusPanel.style.width = 'min(92vw, 430px)';
    arStatusPanel.style.maxWidth = 'calc(100vw - 24px)';
    arStatusPanel.style.pointerEvents = 'auto';

    const messageColor = cableFeedbackTone === 'error'
        ? '#ff9b9b'
        : cableFeedbackTone === 'success'
            ? '#93ffd8'
            : '#d8faff';

    arStatusText.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <strong style="color:#f4fdff;font-size:13px;">${escapeHtml(taskBar.title ?? activeModeConfig?.title ?? 'Task')}</strong>
            <div style="display:flex; align-items:center;">
                <span style="padding:3px 7px;border-radius:999px;background:rgba(0,245,255,0.12);border:1px solid rgba(0,245,255,0.28);color:#9be7ff;font-size:11px;">Task bar</span>
                <button type="button" id="taskbar-toggle-btn" style="flex:0 0 auto; margin-left:8px; padding:4px 8px; background:rgba(10,24,40,0.8); color:#f3fdff; border:1px solid rgba(0,245,255,0.3); border-radius:6px; cursor:pointer; font-size:10px; font-weight:700;">${isTaskBarOpen ? 'Hide' : 'Show'}</button>
            </div>
        </div>
        <div style="margin-top:6px;color:${messageColor};font-size:12px;line-height:1.35;display:${isTaskBarOpen ? 'block' : 'none'};">${escapeHtml(currentMessage)}</div>
    `;

    arSelectionText.style.display = isTaskBarOpen ? 'block' : 'none';

    const steps = taskBar.steps ?? [];
    const deviceTarget = Number.isFinite(taskBar.deviceTarget) ? `/${taskBar.deviceTarget}` : '';
    const linkTarget = Number.isFinite(taskBar.linkTarget) ? `/${taskBar.linkTarget}` : '';

    arSelectionText.innerHTML = `
        <div style="display:grid;gap:5px;margin-top:2px;">
            ${steps.map((step, index) => {
                const done = isTaskStepDone(step);
                const label = typeof step === 'string' ? step : step.label;
                return `
                <div style="display:grid;grid-template-columns:18px minmax(0,1fr);gap:6px;align-items:start;">
                    <span style="display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:${done ? 'rgba(20,220,125,0.22)' : 'rgba(255,107,53,0.18)'};color:${done ? '#7dffbd' : '#ffb08e'};font-size:10px;font-weight:800;border:1px solid ${done ? 'rgba(125,255,189,0.42)' : 'transparent'};">${done ? '✓' : index + 1}</span>
                    <span style="color:${done ? '#93ffd8' : '#d8faff'};font-size:12px;line-height:1.25;">${escapeHtml(label)}</span>
                </div>
            `;
            }).join('')}
        </div>
        <div style="margin-top:8px;padding-top:7px;border-top:1px solid rgba(0,245,255,0.18);color:#9be7ff;font-size:12px;">
            Placed: ${placedDevices.length}${deviceTarget} | Links: ${cableLinks.length}${linkTarget} | Cable: ${CABLE_TYPE_LABELS[selectedCableType]} | Selected: ${selectedDevice ? escapeHtml(getDeviceDisplayName(selectedDevice)) : 'None'}
        </div>
    `;

    const btn = document.getElementById('taskbar-toggle-btn');
    if (btn) {
        suppressXRSelect(btn);
        btn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            isTaskBarOpen = !isTaskBarOpen;
            updateARStatus();
        };
    }
}

function isTaskStepDone(step) {
    if (typeof step === 'string') return false;

    const rule = step?.doneWhen;
    if (!rule) return false;

    if (rule.selectedCableType && selectedCableType !== rule.selectedCableType) {
        return false;
    }

    if (rule.deviceCounts) {
        const entries = Object.entries(rule.deviceCounts);
        const hasEnoughDevices = entries.every(([deviceKey, requiredCount]) =>
            placedDevices.filter((device) => device.userData?.key === deviceKey).length >= requiredCount
        );
        if (!hasEnoughDevices) return false;
    }

    if (rule.deviceStatuses) {
        const expectedStatus = rule.deviceStatuses.status;
        const labels = rule.deviceStatuses.labels ?? [];
        const allStatusesMatch = labels.every((label) => {
            const device = placedDevices.find((item) => item.userData?.label === label);
            return device?.userData?.config?.status === expectedStatus;
        });
        if (!allStatusesMatch) return false;
    }

    if (rule.linkBetweenLabels) {
        const [leftLabel, rightLabel] = rule.linkBetweenLabels;
        const matchingLink = cableLinks.find((link) => {
            const labels = [link.from?.userData?.label, link.to?.userData?.label];
            const sameEndpoints = labels.includes(leftLabel) && labels.includes(rightLabel);
            const sameCable = !rule.cableType || link.cableType === rule.cableType;
            const validEnough = !rule.validLink || link.isValid;
            return sameEndpoints && sameCable && validEnough;
        });

        if (!matchingLink) return false;
    }

    return true;
}

function escapeHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function updateActionButtonsState() {
    if (arExperienceMode === 'intro') return;

    updateButtonState(placeButton, Boolean(session && indicator?.visible), 'Place Selected');
    updateButtonState(configButton, Boolean(selectedDevice), 'Open Config');
    updateButtonState(rotateLeftButton, Boolean(selectedDevice), 'Rotate Left');
    updateButtonState(rotateRightButton, Boolean(selectedDevice), 'Rotate Right');
    updateButtonState(scaleDownButton, Boolean(selectedDevice), 'Scale Down');
    updateButtonState(scaleUpButton, Boolean(selectedDevice), 'Scale Up');
    updateButtonState(deleteButton, Boolean(selectedDevice), 'Delete Selected');
    updateButtonState(clearAllButton, placedDevices.length > 0, 'Clear All Devices And Links');

    if (cableButton) {
        cableButton.disabled = placedDevices.length < 2;
        cableButton.style.opacity = placedDevices.length < 2 ? '0.55' : '1';
        cableButton.style.background = linkModeActive ? 'rgba(0,132,255,0.9)' : 'rgba(38,77,201,0.78)';
        cableButton.style.borderColor = linkModeActive ? '#8fd3ff' : 'rgba(108,163,255,0.55)';
        cableButton.textContent = linkModeActive ? 'Cancel Cable' : 'Cable Tool';
    }

    if (removeCableButton) {
        removeCableButton.disabled = cableLinks.length < 1;
        removeCableButton.style.opacity = cableLinks.length < 1 ? '0.55' : '1';
        removeCableButton.style.background = removeLinkModeActive ? 'rgba(196,62,62,0.95)' : 'rgba(145,54,54,0.9)';
        removeCableButton.style.borderColor = removeLinkModeActive ? '#ffb0b0' : 'rgba(255,129,129,0.5)';
        removeCableButton.textContent = removeLinkModeActive ? 'Cancel Delete' : 'Cable Delete';
    }

    cableTypeButtons.forEach((button) => {
        button.disabled = placedDevices.length < 2;
        button.style.opacity = placedDevices.length < 2 ? '0.55' : '1';
    });
}

function updateButtonState(button, enabled, label) {
    if (!button) return;
    button.disabled = !enabled;
    button.textContent = label;
    button.style.opacity = enabled ? '1' : '0.55';
}

function updateMenuVisibility() {
    if (!menuPanelBody || !menuToggleButton) return;

    menuPanelBody.style.display = isMenuOpen ? 'block' : 'none';
    menuToggleButton.textContent = isMenuOpen ? 'Hide' : 'Show';
}

function getDefinitionByKey(key) {
    return DEVICE_DEFINITIONS.find((definition) => definition.key === key) ?? DEVICE_DEFINITIONS[0];
}

function getDeviceDisplayName(device) {
    const definition = getDefinitionByKey(device.userData.key);
    return device.userData.config?.hostname || device.userData.label || definition.name;
}

function suppressXRSelect(element) {
    element.addEventListener('beforexrselect', (event) => {
        event.preventDefault();
    });
}

function supportsImageTracking() {
    return Boolean(
        'XRFrame' in window &&
        'getImageTrackingResults' in XRFrame.prototype &&
        'ImageBitmap' in window
    );
}