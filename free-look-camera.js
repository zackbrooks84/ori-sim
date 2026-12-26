import * as THREE from 'three';

const movementKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','KeyQ','KeyE','Space']);
const editable = el => el?.isContentEditable || el?.matches?.('input, textarea, select');

export function installFreeLook({camera, controls, button, canvas, enterFree, currentMode}) {
  const keys = new Set(), angles = new THREE.Euler(0,0,0,'YXZ');
  const forward = new THREE.Vector3(), motion = new THREE.Vector3();
  const hint = document.getElementById('keys'), oldHint = hint.innerHTML;
  let active = false, pointer = null, lastX = 0, lastY = 0, distance = 1;

  function clearInput() {
    keys.clear();
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
    canvas.style.cursor = active ? 'grab' : '';
  }
  function toggle(on) {
    if (on === active) return;
    if (on) {
      enterFree();

      const damping = controls.enableDamping, position = camera.position.clone(), rotation = camera.quaternion.clone();
      distance = THREE.MathUtils.clamp(controls.target.distanceTo(position),controls.minDistance,controls.maxDistance);
      controls.enableDamping = false; controls.update(); controls.enableDamping = damping;
      camera.position.copy(position); camera.quaternion.copy(rotation);
      angles.setFromQuaternion(rotation,'YXZ'); angles.z = 0;
      camera.quaternion.setFromEuler(angles); aim();
      controls.enabled = false;
    } else {
      controls.enabled = currentMode() !== 'eyes';
    }
    active = on; clearInput();
    button.classList.toggle('on',on); button.setAttribute('aria-pressed',String(on));
    hint.innerHTML = on ? '<b>Left drag</b> look · <b>W/S</b> fly along view · <b>A/D</b> strafe · arrows also move · <b>Space or E</b> rise · <b>Q</b> descend · <b>Esc</b> exit' : oldHint;
  }
  function aim() {
    controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(forward),distance);
  }
  button.onclick = () => toggle(!active);
  function handleKey(e) {
    if (!active) return;
    if (e.code === 'Escape' && e.type === 'keydown') {
      e.preventDefault(); e.stopImmediatePropagation(); toggle(false); return;
    }
    if (!movementKeys.has(e.code)) return;
    if (e.type === 'keyup') keys.delete(e.code);
    if (editable(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'keydown') keys.add(e.code);
  }
  window.addEventListener('keydown',handleKey,true);
  window.addEventListener('keyup',handleKey,true);
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) clearInput();});
  document.addEventListener('focusin',e=>{if (active && editable(e.target)) clearInput();});
  function pointerEvent(e) {
    if (!active || e.target !== canvas) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'pointerdown' && e.button === 0 && pointer === null) {
      pointer=e.pointerId; lastX=e.clientX; lastY=e.clientY;
      canvas.setPointerCapture(pointer); canvas.style.cursor='grabbing';
    } else if (e.type === 'pointermove' && e.pointerId === pointer) {
      angles.y -= (e.clientX-lastX)*.003;
      angles.x = THREE.MathUtils.clamp(angles.x-(e.clientY-lastY)*.003,-Math.PI/2+.015,Math.PI/2-.015);
      lastX=e.clientX; lastY=e.clientY; camera.quaternion.setFromEuler(angles); aim();
    } else if ((e.type === 'pointerup' || e.type === 'pointercancel' || e.type === 'lostpointercapture') && e.pointerId === pointer) {
      pointer=null; canvas.style.cursor='grab';
    }
  }
  for (const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','click','wheel']) {
    window.addEventListener(event,pointerEvent,{capture:true,passive:false});
  }
  function step(dt) {
    if (!active) return;
    if (currentMode() !== 'free') { toggle(false); return; }
    const axis = (a,b) => Number(keys.has(a)||keys.has(b));
    const ahead = axis('KeyW','ArrowUp') - axis('KeyS','ArrowDown');
    const right = axis('KeyD','ArrowRight') - axis('KeyA','ArrowLeft');
    const up = axis('KeyE','Space') - Number(keys.has('KeyQ'));
    if (!ahead && !right && !up) return;
    motion.set(right*Math.cos(angles.y),up,-right*Math.sin(angles.y));
    motion.addScaledVector(camera.getWorldDirection(forward),ahead).normalize().multiplyScalar(4.5*dt);
    camera.position.add(motion); controls.target.add(motion);
  }
  return {step,stop:()=>toggle(false),get active(){return active;}};
}
