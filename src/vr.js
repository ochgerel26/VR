import * as THREE from 'three';
import { VRButton, HDRLoader } from 'three/examples/jsm/Addons.js';
import { XRControllerModelFactory } from 'three/examples/jsm/webxr/XRControllerModelFactory.js';
import { createRoom1 } from './room1.js';
import { createRoom2 } from './room2.js';
import { createRoom3 } from './room3.js';
import {
    initCore, camera, scene, renderer,
    deviceMeshes, modelLoader,
    setupOrbitControls, showPanel, applyHighlight, getRootModel,
} from './main.js';
import { DEVICE_INFO } from './data.js';

let orbitCtrl;
let ctrl1, ctrl2, grip1, grip2;
let ray1, ray2;
let vrBrowserPanel = null;
let vrInfoPanel = null;
let vrSelected = null;
let vrHovered = null;
let factory;
const cameraGroup = new THREE.Group();
const clock = new THREE.Timer();
const roomRegistry = new Map();
const DEFAULT_ROOM_ID = 'room1';
let activeRoomId = DEFAULT_ROOM_ID;

const _raycaster = new THREE.Raycaster();

const VR_CONTROLS = {
    triggerSensitivity: 0.8,
    gripSensitivity: 0.7,
    thumbstickDeadzone: 0.2,
    moveSpeed: 1.5,
    hapticFeedback: true,
};

const ROOMS = [
    { id: 'main', label: 'Төхөөрөмж танилцуулга' },
    { id: 'room3', label: 'Туршилтын тэнхим' },
    { id: 'room1', label: 'Лекцийн тэнхим' },
];

const ROOM_BOUNDS = {
    room1: { minX: -4.15, maxX: 4.15, minZ: -4.15, maxZ: 4.15 },
    room2: { minX: -4.15, maxX: 4.15, minZ: -4.15, maxZ: 4.15 },
    room3: { minX: -4.15, maxX: 4.15, minZ: -4.15, maxZ: 4.15 },
};

export async function initVR() {
    await initCore('VR');

    scene.add(cameraGroup);
    cameraGroup.add(camera);

    camera.position.set(-7.5, 2.5, 0);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.35;

    orbitCtrl = setupOrbitControls();

    new HDRLoader().load('/resources/envmap.hdr', texture => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = texture;
        scene.environment = texture;
        setMainRoomVisible(activeRoomId === 'main');
    });

    const sessionInit = {
        optionalFeatures: ['local-floor', 'hand-tracking', 'dom-overlay'],
        domOverlay: { root: document.body }
    };

    document.body.appendChild(VRButton.createButton(renderer, sessionInit));
    buildBackButton();

    factory = new XRControllerModelFactory();

    ctrl1 = renderer.xr.getController(0);
    ctrl1.addEventListener('selectstart', () => onTrigger(ctrl1));
    ctrl1.addEventListener('squeezestart', () => onGrip(ctrl1, 'start'));
    ctrl1.addEventListener('squeezeend', () => onGrip(ctrl1, 'end'));
    cameraGroup.add(ctrl1);

    grip1 = renderer.xr.getControllerGrip(0);
    grip1.add(factory.createControllerModel(grip1));
    cameraGroup.add(grip1);

    ctrl2 = renderer.xr.getController(1);
    ctrl2.addEventListener('selectstart', () => onTrigger(ctrl2));
    ctrl2.addEventListener('squeezestart', () => onGrip(ctrl2, 'start'));
    ctrl2.addEventListener('squeezeend', () => onGrip(ctrl2, 'end'));
    cameraGroup.add(ctrl2);

    grip2 = renderer.xr.getControllerGrip(1);
    grip2.add(factory.createControllerModel(grip2));
    cameraGroup.add(grip2);

    ray1 = buildRay();
    ctrl1.add(ray1);
    ray2 = buildRay();
    ctrl2.add(ray2);

    buildBrowserPanel();
    buildInfoPanel();
    buildRooms();
    switchRoom(DEFAULT_ROOM_ID);

    renderer.xr.addEventListener('sessionstart', () => {
        if (orbitCtrl) orbitCtrl.enabled = false;

        ['vr-back-btn'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.add('vr-visible');
        });
        logVRSessionStart();
    });

    renderer.xr.addEventListener('sessionend', () => {
        if (orbitCtrl) orbitCtrl.enabled = true;
        if (vrBrowserPanel) vrBrowserPanel.visible = false;
        if (vrInfoPanel) vrInfoPanel.visible = false;

        ['vr-back-btn'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.remove('vr-visible');
        });
        logVRSessionEnd();
    });

    renderer.setAnimationLoop(renderVR);
}

function buildRooms() {
    roomRegistry.set('main', {
        id: 'main',
        userData: {},
        setVisible: setMainRoomVisible,
    });

    const room1 = createRoom1(scene, camera, renderer);
    const room2 = createRoom2(scene);
    const room3 = createRoom3(scene, camera, renderer);

    room1.visible = false;
    room2.visible = false;
    room3.visible = false;

    roomRegistry.set('room1', room1);
    roomRegistry.set('room2', room2);
    roomRegistry.set('room3', room3);
}

function setMainRoomVisible(visible) {
    [...deviceMeshes, modelLoader?.m_table].forEach(mesh => {
        if (mesh) mesh.visible = visible;
    });
}

function switchRoom(roomId) {
    if (!roomRegistry.has(roomId)) return;

    deselectVR();

    roomRegistry.forEach((room, id) => {
        const isActive = id === roomId;
        if (typeof room.setVisible === 'function') {
            room.setVisible(isActive);
        } else {
            room.visible = isActive;
        }
    });

    activeRoomId = roomId;
    resetPlayerForRoom(roomId);
    syncPanelSelection();
}

function resetPlayerForRoom(roomId) {
    cameraGroup.position.set(0, 0, 0);

    if (roomId === 'main') {
        camera.position.set(-7.5, 2.5, 0);
        camera.lookAt(0, 1.2, 0);
        return;
    }

    camera.position.set(0, 1.6, 3.5);
    camera.lookAt(0, 1.6, 0);
    clampPlayerToRoom(roomId);
}

function clampPlayerToRoom(roomId) {
    const bounds = ROOM_BOUNDS[roomId];
    if (!bounds) return;

    cameraGroup.position.x = THREE.MathUtils.clamp(cameraGroup.position.x, bounds.minX, bounds.maxX);
    cameraGroup.position.z = THREE.MathUtils.clamp(cameraGroup.position.z, bounds.minZ, bounds.maxZ);
}

function syncPanelSelection() {
    if (!vrBrowserPanel?.userData?.canvas) return;
    drawPanel(vrBrowserPanel.userData.canvas);
    vrBrowserPanel.userData.texture.needsUpdate = true;
}

function hideVRInfoPanel() {
    if (vrInfoPanel) vrInfoPanel.visible = false;
}

function drawWrappedText(ctx, text, x, startY, maxWidth, lineHeight, maxLines) {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    if (!words.length) return startY;

    let line = '';
    let lineCount = 0;
    let y = startY;

    for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        if (ctx.measureText(testLine).width <= maxWidth) {
            line = testLine;
            continue;
        }

        ctx.fillText(line || word, x, y);
        lineCount += 1;
        if (lineCount >= maxLines) return y;
        y += lineHeight;
        line = line ? word : '';
    }

    if (line && lineCount < maxLines) {
        ctx.fillText(line, x, y);
    }

    return y;
}

function updateVRHover() {
    if (activeRoomId !== 'main') {
        if (vrHovered) {
            applyHighlight(vrHovered, false);
            vrHovered = null;
        }
        const tip = document.getElementById('tip');
        if (tip) tip.style.display = 'none';
        return;
    }

    const activeCtrl = ctrl2 || ctrl1;
    if (!activeCtrl) return;

    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3(0, 0, -1);
    const rot = new THREE.Matrix4().extractRotation(activeCtrl.matrixWorld);
    origin.setFromMatrixPosition(activeCtrl.matrixWorld);
    direction.applyMatrix4(rot).normalize();

    _raycaster.set(origin, direction);

    const hits = _raycaster.intersectObjects(deviceMeshes, true);
    const tip = document.getElementById('tip');

    if (hits.length > 0) {
        const root = getRootModel(hits[0].object);
        if (vrHovered && vrHovered !== root) applyHighlight(vrHovered, false);
        vrHovered = root;
        applyHighlight(root, true);

        if (tip) {
            const info = DEVICE_INFO[root.userData.key];
            tip.style.display = 'block';
            tip.style.left = '50%';
            tip.style.top = '65%';
            tip.textContent = (info?.name ?? 'Device') + ' - Trigger darj uzne';
        }
    } else {
        if (vrHovered) {
            applyHighlight(vrHovered, false);
            vrHovered = null;
        }
        if (tip) tip.style.display = 'none';
    }
}

function buildRay() {
    const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -1),
    ]);
    const mat = new THREE.LineBasicMaterial({
        color: 0x00f5ff,
        transparent: true,
        opacity: 0.5,
    });
    const line = new THREE.Line(geo, mat);
    line.scale.z = 10;
    return line;
}

function onTrigger(controller) {
    if (VR_CONTROLS.hapticFeedback && controller.hapticActuators?.length > 0) {
        controller.hapticActuators[0].pulse(VR_CONTROLS.triggerSensitivity, 100);
    }

    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3(0, 0, -1);
    const rot = new THREE.Matrix4().extractRotation(controller.matrixWorld);
    origin.setFromMatrixPosition(controller.matrixWorld);
    direction.applyMatrix4(rot).normalize();
    _raycaster.set(origin, direction);
    _raycaster.camera = camera;

    if (vrBrowserPanel?.visible) {
        const panelHits = _raycaster.intersectObject(vrBrowserPanel);
        if (panelHits.length > 0) {
            handlePanelHit(panelHits[0].uv);
            return;
        }
    }

    if (handleActiveRoomHit()) {
        return;
    }

    if (activeRoomId === 'main') {
        const meshHits = _raycaster.intersectObjects(deviceMeshes, true);
        if (meshHits.length > 0) {
            selectModelVR(meshHits[0].object);
        } else {
            deselectVR();
        }
        return;
    }

    deselectVR();
}

function handleActiveRoomHit() {
    const activeRoom = roomRegistry.get(activeRoomId);
    if (!activeRoom || activeRoomId === 'main') return false;

    _raycaster.camera = camera;
    const roomHits = _raycaster
        .intersectObject(activeRoom, true)
        .filter(hit => !hit.object.isSprite);
    if (!roomHits.length) return false;

    let node = roomHits[0].object;
    while (node) {
        const targetRoom = resolveTargetRoom(node);
        if (targetRoom) {
            switchRoom(targetRoom);
            return true;
        }
        node = node.parent;
    }

    if (typeof activeRoom.userData?.onClick === 'function') {
        return activeRoom.userData.onClick(_raycaster) === true;
    }

    return false;
}

function resolveTargetRoom(node) {
    if (node.userData?.targetRoom) return node.userData.targetRoom;

    switch (node.userData?.kind) {
        case 'backDoor':
            return activeRoomId === 'room3' ? 'room2' : 'room1';
        case 'labDoor':
            return 'room3';
        default:
            return null;
    }
}

function onGrip(controller, eventType) {
    const activeRoom = roomRegistry.get(activeRoomId);
    if (eventType === 'start' && typeof activeRoom?.userData?.onGripStart === 'function') {
        if (activeRoom.userData.onGripStart(controller) === true) return;
    }
    if (eventType === 'end' && typeof activeRoom?.userData?.onGripEnd === 'function') {
        if (activeRoom.userData.onGripEnd(controller) === true) return;
    }

    if (eventType === 'start' && vrBrowserPanel) {
        vrBrowserPanel.visible = !vrBrowserPanel.visible;
        if (vrBrowserPanel.visible) {
            hideVRInfoPanel();
            const headPos = new THREE.Vector3();
            const dir = new THREE.Vector3();
            camera.getWorldPosition(headPos);
            camera.getWorldDirection(dir);
            vrBrowserPanel.position.copy(headPos).addScaledVector(dir, 1.3);
            vrBrowserPanel.lookAt(headPos);
            syncPanelSelection();
        }
    }
}

function getThumbstickAxes(gamepad) {
    const axes = gamepad?.axes ?? [];
    if (axes.length >= 4 && (Math.abs(axes[2]) > 0 || Math.abs(axes[3]) > 0)) {
        return { x: axes[2], y: axes[3] };
    }
    return { x: axes[0] ?? 0, y: axes[1] ?? 0 };
}

function getXRInputSources(session) {
    return Array.from(session?.inputSources ?? []);
}

function getMovementInputSource(session) {
    const sources = getXRInputSources(session).filter(source => source?.gamepad);
    if (!sources.length) return null;

    return (
        sources.find(source => source.handedness === 'left') ??
        sources.find(source => (source.gamepad?.axes?.length ?? 0) >= 2) ??
        null
    );
}

function updateThumbstickInput(deltaTime) {
    const session = renderer.xr.getSession();
    if (!session) return;

    const moveSource = getMovementInputSource(session);
    if (!moveSource?.gamepad) return;

    const { x: thumbX, y: thumbY } = getThumbstickAxes(moveSource.gamepad);
    if (
        Math.abs(thumbX) <= VR_CONTROLS.thumbstickDeadzone &&
        Math.abs(thumbY) <= VR_CONTROLS.thumbstickDeadzone
    ) {
        return;
    }

    const moveSpeed = VR_CONTROLS.moveSpeed * deltaTime;
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    direction.y = 0;
    direction.normalize();

    const rightDir = new THREE.Vector3().crossVectors(direction, camera.up).normalize();
    cameraGroup.position.addScaledVector(direction, -thumbY * moveSpeed);
    cameraGroup.position.addScaledVector(rightDir, thumbX * moveSpeed);
    clampPlayerToRoom(activeRoomId);
}

function selectModelVR(mesh) {
    const root = getRootModel(mesh);
    if (vrSelected && vrSelected !== root) applyHighlight(vrSelected, false);
    vrSelected = root;
    applyHighlight(root, true);
    const info = DEVICE_INFO[root.userData.key];
    if (info) {
        if (renderer.xr.isPresenting) {
            showVRInfoPanel(info);
            const popup = document.getElementById('popup');
            if (popup) popup.style.display = 'none';
        } else {
            showPanel(info, root);
            positionPopupCenter();
        }
    }
}

function deselectVR() {
    if (vrSelected) {
        applyHighlight(vrSelected, false);
        vrSelected = null;
    }
    hideVRInfoPanel();
    const popup = document.getElementById('popup');
    if (popup) popup.style.display = 'none';
}

function positionPopupCenter() {
    const popup = document.getElementById('popup');
    if (!popup) return;
    requestAnimationFrame(() => {
        popup.style.left = ((innerWidth - popup.offsetWidth) / 2) + 'px';
        popup.style.top = ((innerHeight - popup.offsetHeight) / 2) + 'px';
    });
}

function buildBrowserPanel() {
    const W = 900;
    const H = 600;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    drawPanel(canvas);

    const texture = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(1.6, 0.9);
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });

    vrBrowserPanel = new THREE.Mesh(geo, mat);
    if (vrBrowserPanel) vrBrowserPanel.visible = false;
    vrBrowserPanel.userData = { canvas, texture, W, H };
    scene.add(vrBrowserPanel);
}

function buildInfoPanel() {
    const W = 1024;
    const H = 640;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;

    const texture = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(1.45, 0.92);
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });

    vrInfoPanel = new THREE.Mesh(geo, mat);
    vrInfoPanel.visible = false;
    vrInfoPanel.userData = { canvas, texture };
    scene.add(vrInfoPanel);
}

function showVRInfoPanel(info) {
    if (!vrInfoPanel?.userData?.canvas) return;

    const canvas = vrInfoPanel.userData.canvas;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6, 14, 28, 0.96)';
    rrect(ctx, 0, 0, W, H, 28);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 245, 255, 0.35)';
    ctx.lineWidth = 4;
    rrect(ctx, 10, 10, W - 20, H - 20, 24);
    ctx.stroke();

    ctx.fillStyle = info.color ?? '#00f5ff';
    ctx.font = 'bold 40px Arial';
    ctx.fillText(`${info.icon ?? ''} ${info.name ?? 'DEVICE'}`.trim(), 42, 72);

    ctx.fillStyle = '#9ad8ff';
    ctx.font = '24px Arial';
    ctx.fillText(info.type ?? '', 42, 114);

    ctx.fillStyle = '#ffffff';
    ctx.font = '26px Arial';
    const lines = Array.isArray(info.info) ? info.info : [];
    let y = 176;

    lines.slice(0, 5).forEach(line => {
        y = drawWrappedText(ctx, `- ${line}`, 48, y, W - 96, 40, 2) + 28;
    });

    if (info.mediaType === 'video' && info.mediaSrc) {
        ctx.fillStyle = '#7be7ff';
        ctx.font = 'bold 24px Arial';
        ctx.fillText('Video tailbar available on desktop panel', 42, H - 84);
    } else if (info.mediaType === 'audio') {
        ctx.fillStyle = '#7be7ff';
        ctx.font = 'bold 24px Arial';
        ctx.fillText('Audio tailbar available on desktop panel', 42, H - 84);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '22px Arial';
    ctx.fillText('Hooson zai ruu trigger hiivel panel haagdana', 42, H - 36);

    vrInfoPanel.userData.texture.needsUpdate = true;

    const headPos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    camera.getWorldPosition(headPos);
    camera.getWorldDirection(dir);
    vrBrowserPanel.visible = false;
    vrInfoPanel.position.copy(headPos).addScaledVector(dir, 1.15);
    vrInfoPanel.position.y = Math.max(1.2, vrInfoPanel.position.y - 0.08);
    vrInfoPanel.lookAt(headPos);
    vrInfoPanel.visible = true;
}

function drawPanel(canvas) {
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10, 20, 40, 0.95)';
    rrect(ctx, 0, 0, W, H, 20);
    ctx.fill();

    ctx.fillStyle = '#00f5ff';
    ctx.font = 'bold 40px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('VR ROOM NAVIGATION', W / 2, 75);

    const bW = 360;
    const bH = 70;
    const gap = 20;
    const startY = 150;

    ROOMS.forEach((room, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = (W - (2 * bW + gap)) / 2 + col * (bW + gap);
        const y = startY + row * (bH + gap);
        const isActive = room.id === activeRoomId;

        ctx.fillStyle = isActive ? 'rgba(0, 245, 255, 0.24)' : 'rgba(0, 245, 255, 0.1)';
        ctx.strokeStyle = isActive ? '#00f5ff' : 'rgba(0, 245, 255, 0.4)';
        rrect(ctx, x, y, bW, bH, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isActive ? '#00f5ff' : '#ffffff';
        ctx.font = 'bold 24px Arial';
        ctx.fillText(room.label, x + bW / 2, y + bH / 2 + 10);
        room._hit = { x, y, w: bW, h: bH };
    });

    const exitW = 360;
    const exitH = 70;
    const exitX = (W - exitW) / 2;
    const exitY = H - 160;

    ctx.fillStyle = 'rgba(255, 50, 80, 0.2)';
    ctx.strokeStyle = '#ff3250';
    rrect(ctx, exitX, exitY, exitW, exitH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff3250';
    ctx.font = 'bold 30px Arial';
    ctx.fillText('EXIT VR', W / 2, exitY + exitH / 2 + 10);
    canvas._exitHit = { x: exitX, y: exitY, w: exitW, h: exitH };
}

function handlePanelHit(uv) {
    if (!uv || !vrBrowserPanel) return;

    const { W, H, canvas } = vrBrowserPanel.userData;
    const px = uv.x * W;
    const py = (1 - uv.y) * H;

    const exit = canvas._exitHit;
    if (exit && px >= exit.x && px <= exit.x + exit.w && py >= exit.y && py <= exit.y + exit.h) {
        const session = renderer.xr.getSession();
        if (session) session.end();
        return;
    }

    ROOMS.forEach(room => {
        const hit = room._hit;
        if (hit && px >= hit.x && px <= hit.x + hit.w && py >= hit.y && py <= hit.y + hit.h) {
            switchRoom(room.id);
        }
    });
}

function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function buildBackButton() {
    const btn = document.createElement('button');
    btn.id = 'vr-back-btn';
    btn.textContent = 'EXIT VR';
    btn.onclick = () => {
        const session = renderer.xr.getSession();
        if (session) session.end();
    };
    document.body.appendChild(btn);
}

function logVRSessionStart() {
    console.log('%c[VR Started]', 'color: #00ff88;');
}

function logVRSessionEnd() {
    console.log('%c[VR Ended]', 'color: #ff3860;');
}

function renderVR(timestamp) {
    clock.update(timestamp);
    const dt = clock.getDelta();

    if (renderer.xr.isPresenting) {
        updateThumbstickInput(dt);
        updateVRHover();
    } else if (orbitCtrl) {
        orbitCtrl.update();
    }

    const activeRoom = roomRegistry.get(activeRoomId);
    if (activeRoom && typeof activeRoom.userData?.update === 'function') {
        activeRoom.userData.update(dt, cameraGroup);
    }

    renderer.render(scene, camera);
}
