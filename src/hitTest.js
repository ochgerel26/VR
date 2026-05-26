import * as THREE from 'three';

let hitTestSource = null;
let hitTestSourceRequested = false;

export function onSelect(indicator, model) {
    if (!indicator.visible) return;

    model.position.setFromMatrixPosition(indicator.matrix);
    model.quaternion.setFromRotationMatrix(indicator.matrix);
    model.visible = true;
    indicator.visible = false;
}

export function createIndicator() {
    const geometry = new THREE.RingGeometry(0.015, 0.025, 32).rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const indicator = new THREE.Mesh(geometry, material);
    indicator.matrixAutoUpdate = false;
    indicator.visible = false;
    return indicator;
}

export function hitTest(session, frame, indicator, renderer) {
    if (!session) return;

    const referenceSpace = renderer.xr.getReferenceSpace();

    if (!hitTestSourceRequested) {
        session.requestReferenceSpace('viewer').then((viewerSpace) => {
            session.requestHitTestSource({ space: viewerSpace }).then((source) => {
                hitTestSource = source;
            }).catch((error) => {
                console.error('Error creating hit-test source:', error);
            });
        }).catch((error) => {
            console.error('Error requesting viewer space:', error);
        });

        session.addEventListener('end', () => {
            hitTestSourceRequested = false;
            hitTestSource?.cancel?.();
            hitTestSource = null;
        }, { once: true });

        hitTestSourceRequested = true;
    }

    if (!hitTestSource) return;

    const hitTestResults = frame.getHitTestResults(hitTestSource);
    if (hitTestResults.length === 0) {
        indicator.visible = false;
        return;
    }

    const pose = hitTestResults[0].getPose(referenceSpace);
    if (!pose) {
        indicator.visible = false;
        return;
    }

    indicator.visible = true;
    indicator.matrix.fromArray(pose.transform.matrix);
}
