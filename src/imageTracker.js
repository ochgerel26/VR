import * as THREE from 'three';

export class ImageTrackingManager {
    constructor() {
        this.smoothedPosition = new THREE.Vector3();
        this.smoothedQuaternion = new THREE.Quaternion();
        this.smoothingFactor = 0.1;
        this.isFirstFrame = true;
    }

    async loadMarkerImage(path) {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        const imageLoadPromise = new Promise((resolve, reject) => {
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`Image failed to load. Check if ${path} exists`));
        });

        img.src = path;
        await imageLoadPromise;

        if (img.width === 0 || img.height === 0) {
            throw new Error('Image has invalid dimensions');
        }

        try {
            return await createImageBitmap(img);
        } catch {
            return createImageBitmap(img, {
                resizeWidth: Math.min(img.width, 1024),
                resizeHeight: Math.min(img.height, 1024),
                resizeQuality: 'high'
            });
        }
    }

    updateTrackedObject(object, pose) {
        object.matrix.fromArray(pose.transform.matrix);
        object.matrix.decompose(object.position, object.quaternion, object.scale);

        if (this.isFirstFrame) {
            this.smoothedPosition.copy(object.position);
            this.smoothedQuaternion.copy(object.quaternion);
            this.isFirstFrame = false;
        }

        this.smoothedPosition.lerp(object.position, this.smoothingFactor);
        this.smoothedQuaternion.slerp(object.quaternion, this.smoothingFactor);

        object.position.copy(this.smoothedPosition);
        object.quaternion.copy(this.smoothedQuaternion);
    }

    updateModelPosition(model, pose) {
        this.updateTrackedObject(model, pose);
    }

    reset() {
        this.isFirstFrame = true;
    }
}
