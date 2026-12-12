import {nearestRow} from "./stereo.mjs";
import {worldPoint,pointBone,pairedChain,scaleOf,fitChain,aim} from "./lift.mjs";
import * as T from "three";
const V = (...a) => new T.Vector3(...a),
  cl = (a, l, h) => Math.max(l, Math.min(a, h));
let arena = null;
function kit(image, away) {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  let g = c.getContext("2d");
  g.drawImage(image, 0, 0);
  let im = g.getImageData(0, 0, 1024, 1024),
    p = im.data;
  for (let i = 0; i < p.length; i += 4) {
    let r = p[i],
      v = p[i + 1],
      b = p[i + 2];
    if (r > 125 && v < r * 0.69 && b < r * 0.34) {
      let base = away ? [232, 241, 233] : [20, 46, 32];
      for (let j = 0; j < 3; j++) p[i + j] = (base[j] * r) / 237;
    } else if (r > 175 && v > 175 && b > 155 && !away) {
      p[i] = r * 0.075;
      p[i + 1] = v * 0.15;
      p[i + 2] = b * 0.11;
    }
  }
  g.putImageData(im, 0, 0);
  let tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.81,
    side: T.DoubleSide,
  });
}
function geometry(buf) {
  const n = new Uint32Array(buf, 0, 1)[0],
    a = new Float32Array(buf, 4, n * 8),
    g = new T.BufferGeometry(),
    xyz = [],
    norm = [],
    uv = [],
    idx = [],
    weights = [];
  for (let i = 0; i < n; i++) {
    let [x, y, z, nx, ny, nz, u, v] = a.subarray(i * 8, i * 8 + 8);
    xyz.push(x, y, z);
    norm.push(nx, ny, nz);
    uv.push(u, v);
    let side = x > 0 ? 2 : 7,
      X = Math.abs(x),
      l = 0,
      r = 1,
      w = cl((y + 0.03) / 0.27, 0, 1);
    if (y < 0.64 && y > -0.135 && X > 0.234 + Math.max(0, 0.38 - y) * 0.088) {
      l = side;
      r = side + 1;
      w = cl((0.36 - y) / 0.14, 0, 1);
      if (y > 0.49) {
        l = 1;
        r = side;
        w = cl((0.65 - y) / 0.16, 0, 1);
      }
    } else if (y < -0.03) {
      l = 0;
      r = side + 2;
      w = cl((-0.03 - y) / 0.18, 0, 1);
      if (y < -0.37) {
        l = side + 2;
        r = side + 3;
        w = cl((-0.37 - y) / 0.15, 0, 1);
      }
      if (y < -0.72) {
        l = side + 3;
        r = side + 4;
        w = cl((-0.72 - y) / 0.13, 0, 1);
      }
    }
    if (y > .59 && X < .21) {
      l=1; r=12; w=cl((y-.59)/.12,0,1);
    }
    idx.push(l, r, 0, 0);
    weights.push(1 - w, w, 0, 0);
  }
  for (let [name, val, d] of [
    ["position", xyz, 3],
    ["normal", norm, 3],
    ["uv", uv, 2],
    ["skinWeight", weights, 4],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(val, d));
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(idx, 4));
  g.setIndex(new T.BufferAttribute(new Uint16Array(buf, 4 + 32 * n), 1));
  return g;
}
function jointsAt(samples, t) {
  if (!samples?.length) return null;
  let lo = 0,
    hi = samples.length;
  while (lo < hi) {
    let mid = (lo + hi) >> 1;
    if (samples[mid][0] < t) lo = mid + 1;
    else hi = mid;
  }
  let a = samples[lo - 1],
    b = samples[lo];
  if (b?.[0] === t) return b[1];
  if (!a || !b || b[0] - a[0] > 0.32)
    return [a, b].find((q) => q && Math.abs(q[0] - t) < 0.105)?.[1];
  let u = (t - a[0]) / (b[0] - a[0]);
  u = u * u * (3 - 2 * u);
  return a[1].map((v, j) => v.map((x, k) =>
    k === 2 ? Math.min(x, b[1][j][k]) : x * (1 - u) + b[1][j][k] * u
  ));
}
function athlete(geo, mat) {
  let mesh = new T.SkinnedMesh(geo, mat),
    b = [];
  function joint(parent, x, y, z) {
    let bone = new T.Bone();
    bone.position.set(x, y, z);
    parent.add(bone);
    b.push(bone);
    return bone;
  }
  let root = joint(mesh, 0, 0, 0),
    spine = joint(root, 0, 0.08, 0);
  for (let j of [1, -1]) {
    let shoulder = joint(spine, 0.219 * j, 0.46, 0);
    joint(shoulder, j * 0.102, -0.255, 0);
    let hip = joint(root, j * 0.118, -0.094, 0),
      knee = joint(hip, j * 0.04, -0.357, 0.012);
    joint(knee, j * 0.019, -0.36, -0.02);
  }
  joint(spine,0,.54,0);
  mesh.bind(new T.Skeleton(b));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  let group = new T.Group();
  group.add(mesh);
  let dec = document.createElement("canvas");
  dec.width = dec.height = 128;
  let tex = new T.CanvasTexture(dec);
  tex.colorSpace = T.SRGBColorSpace;
  let tag = new T.Sprite(
    new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }),
  );
  tag.scale.setScalar(1.42);
  tag.position.y = 7.32;
  tag.renderOrder = 4;
  group.add(tag);
  let ring = new T.Mesh(
    new T.RingGeometry(1.18, 1.29, 40),
    new T.MeshBasicMaterial({ color: 0x84ff65, side: T.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);
  let cloth = document.createElement("canvas");
  cloth.width = cloth.height = 256;
  let print = new T.CanvasTexture(cloth);
  print.colorSpace = T.SRGBColorSpace;
  const kits = mat.map((m, side) => {
    let kit = m.clone();
    kit.onBeforeCompile = (shader) => {
      shader.uniforms.letters = { value: print };
      shader.vertexShader =
        "varying vec3 rest;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nrest=position;",
        );
      shader.fragmentShader =
        "uniform sampler2D letters;varying vec3 rest;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `#include <map_fragment>
 vec2 st=vec2(rest.x*sign(rest.z)/.325+.5,(rest.y-.18)/.32);
 if(abs(rest.z)>.052&&min(st.x,st.y)>0.&&max(st.x,st.y)<1.){
 vec4 stamp=texture2D(letters,st);
 diffuseColor.rgb=mix(diffuseColor.rgb,stamp.rgb,stamp.a);
 }
 if(abs(rest.x)<.22&&rest.y>-.045&&rest.y<-.019)diffuseColor.rgb=vec3(.012,.035,.02);
 `,
        );
    };
    return kit;
  });
  let last = "";
  return {
    group,
    move(p, t, a, pre, next, ball, selected, mode, index) {
      let [x, y] = a,
        dx = next[0] - pre[0],
        dy = next[1] - pre[1],
        speed = cl(Math.hypot(dx, dy) / 3.1, 0, 1),
        key = p.team + "-" + p.n;
      if (key !== last) {
        last = key;
        mesh.material = kits[p.team];
        let ink = cloth.getContext("2d");
        ink.clearRect(0, 0, 256, 256);
        ink.textAlign = "center";
        ink.fillStyle = p.team ? "#102a21" : "#adff8b";
        ink.font = "900 37px Arial";
        ink.fillText("KINETIC", 128, 48);
        ink.font = "900 151px Arial";
        ink.fillText(p.n, 128, 196, 235);
        print.needsUpdate = true;
        let c = dec.getContext("2d");
        c.clearRect(0, 0, 128, 128);
        c.fillStyle = "#07140b";
        c.beginPath();
        c.arc(64, 64, 62, 0, 7);
        c.fill();
        c.fillStyle = p.team ? "white" : "#72fa66";
        c.beginPath();
        c.arc(64, 64, 54, 0, 7);
        c.fill();
        c.fillStyle = "#07140b";
        c.font = "bold 60px Arial";
        c.textAlign = "center";
        c.fillText(p.n, 64, 85);
      }
      group.position.set(x, 0, y);
      ring.visible = selected;
      tag.visible = !(selected && mode === 4);
      tag.position.y = p.heightCm ? p.heightCm / 30.48 + 1.04 : 7.32;
      let size = p.heightCm
        ? cl(p.heightCm, 120, 245) / 58.21
        : 3.24 + (index % 4) * 0.064;
      let girth = cl(p.width || 1, 0.8, 1.25);
      mesh.scale.set(size * girth, size, size * girth);
      mesh.rotation.y = Math.atan2(
        speed > 0.14 ? dx : (ball?.[0] ?? 47) - x,
        speed > 0.14 ? dy : (ball?.[1] ?? 25) - y,
      );
      let phase = t * 12.5 + index,
        pose = jointsAt(p.joints, t);
      let bend = 0.11 + speed * 0.21,
        handling = ball && Math.hypot(x - ball[0], y - ball[1]) < 2.8;
      // Resolve observed screen lean into the avatar's local axes.
      let roll = 0;
      if (pose && [5,6,11,12].every(i => pose[i][2] > .6)) {
        const offset = axis => (pose[5][axis]+pose[6][axis]-pose[11][axis]-pose[12][axis])/2;
        if (offset(1) < -8) {
          const lean = cl(Math.atan2(offset(0), -offset(1)), -.55, .55);
          roll = -lean * Math.cos(mesh.rotation.y);
          bend = cl(.35 * bend + lean * Math.sin(mesh.rotation.y), -.25, .65);
        }
      }
      b[1].rotation.set(bend, 0.14 * speed * Math.cos(phase), roll);
      const sample=nearestRow(p.stereo||[],t,0);
      const points=sample && Math.abs(sample[0]-t)<=.105 ?
        sample[1].map(q=>q && worldPoint(q)) : null;
      let hips, shoulders;
      if(points){
        hips=points[11].clone().lerp(points[12],.5);
        shoulders=points[5].clone().lerp(points[6],.5);
        group.position.set(hips.x,0,hips.z);
        const across=points[5].clone().sub(points[6]);
        mesh.rotation.y=Math.atan2(-across.z,across.x);
        b[1].quaternion.identity();
        pointBone(b[1],V(0,1,0),mesh.quaternion,hips,shoulders);
      }
      const scale = scaleOf(pose);
      const torso = mesh.quaternion.clone().multiply(b[1].quaternion);
      b[12].quaternion.identity();
      if (scale) {
        const neck = [0,1].map(k => (pose[5][k]+pose[6][k])/2);
        aim(b[12],V(0,1,0),[...neck,1],pose[0],scale,torso,.23);
      }
      if(points)pointBone(b[12],V(0,1,0),torso,shoulders,points[0]);
      let lowest = 0;
      for (let j = 0; j < 2; j++) {
        let s = j ? -1 : 1,
          i = j ? 7 : 2,
          stride = Math.sin(phase) * s * speed;
        let upper = -0.24 + stride * 0.56,
          elbow = -0.45 - 0.6 * speed,
          leg = -0.17 - stride * 0.6,
          knee = 0.31 + speed * (0.48 + 0.46 * s * Math.cos(phase));
        if (handling && j) {
          upper = -0.35;
          elbow = -0.9 + 0.38 * Math.sin(t * 13);
        }
        if (pose) {
          let [sh, e, w, h, k, f] = [5, 7, 9, 11, 13, 15].map(
            (q) => pose[q + j],
          );
          let angle = (a, b, c) => {
            let X = [a[0] - b[0], a[1] - b[1]],
              Y = [c[0] - b[0], c[1] - b[1]];
            return Math.acos(
              cl(
                -(X[0] * Y[0] + X[1] * Y[1]) /
                  (Math.hypot(...X) * Math.hypot(...Y) || 1),
                -1,
                1,
              ),
            );
          };
          if (Math.min(sh[2], e[2], w[2]) > 0.5) {
            upper = -cl(
              Math.atan2(Math.abs(e[0] - sh[0]), e[1] - sh[1]),
              0,
              2.9,
            );
            elbow = -cl(angle(sh, e, w), 0.08, 2.35);
          }
          if (Math.min(h[2], k[2], f[2]) > 0.5) {
            knee = cl(angle(h, k, f), 0.05, 1.55);
            leg = cl(
              Math.atan2((k[0] - h[0]) * (dx < 0 ? 1 : -1), k[1] - h[1]),
              -1.3,
              0.65,
            );
          }
        }
        b[i].rotation.set(upper, 0, -s * 0.12);
        b[i + 1].rotation.x = elbow;
        b[i + 2].rotation.set(leg, 0, s * 0.028);
        b[i + 3].rotation.x = knee;
        b[i + 4].rotation.x = -leg - knee;
        if (scale || points) {
          fitChain(b,i,pose,[5+j,7+j,9+j],scale,torso,true);
          fitChain(b,i+2,pose,[11+j,13+j,15+j],scale,mesh.quaternion,false);
          if(points){
            pairedChain(b,i,points,[5+j,7+j,9+j],torso,true);
            pairedChain(b,i+2,points,[11+j,13+j,15+j],mesh.quaternion,false);
          }
          const thigh = b[i+2].quaternion;
          const shin = thigh.clone().multiply(b[i+3].quaternion);
          b[i+4].quaternion.copy(shin).invert();
          const ankle = b[i+3].position.clone().applyQuaternion(thigh)
            .add(b[i+4].position.clone().applyQuaternion(shin));
          lowest = Math.max(lowest,.094-ankle.y+.146);
          continue;
        }
        lowest = Math.max(
          lowest,
          0.094 +
            0.357 * Math.cos(leg) +
            0.012 * Math.sin(leg) +
            0.36 * Math.cos(leg + knee) -
            0.02 * Math.sin(leg + knee) +
            0.146,
        );
      }
      mesh.position.y = hips ? Math.max(lowest*size,hips.y+.094*size) : lowest*size;
    },
  };
}
function build(canvas, buf, image) {
  const filming = location.search.includes("capture");
  let renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(filming ? 960 : 1440, filming ? 540 : 624, false);
  if (filming) renderer.shadowMap.type = T.BasicShadowMap;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  let scene = new T.Scene(),
    cam = new T.PerspectiveCamera(38, filming ? 16 / 9 : 1440 / 624, 0.2, 260);
  scene.background = new T.Color(0x10191b);
  let sun = new T.DirectionalLight(0xfff6e6, 2.05);
  sun.position.set(53, 65, 43);
  sun.target.position.set(47, 0, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -57,
    right: 57,
    top: 42,
    bottom: -42,
    near: 1,
    far: 138,
  });
  sun.shadow.normalBias = 0.032;
  scene.add(sun, sun.target, new T.HemisphereLight(0xf1fbff, 0xd0bfac, 1.92));
  function solid(geo, col, x, y, z) {
    let m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: col }));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  const box = (w, h, d, col, x, y, z) =>
    solid(new T.BoxGeometry(w, h, d), col, x, y, z);
  let floor = document.createElement("canvas");
  floor.width = 2256;
  floor.height = 1200;
  let c = floor.getContext("2d");
  let r = 123;
  function random() {
    r = (r * 16807) % 2147483647;
    return r / 2147483647;
  }
  for (let y = 0; y < 1200; y += 12)
    for (let x = -random() * 125; x < 2256; x += 130) {
      c.fillStyle = "hsl(33,51%," + (60 + random() * 8) + "%)";
      c.fillRect(x, y, 131, 12);
      c.fillStyle = "#60441e21";
      c.fillRect(x, y, 130, 1);
      for (let i = 0; i < 6; i++)
        c.fillRect(x + random() * 80, y + random() * 12, random() * 40, 0.45);
    }
  c.fillStyle = "#15342c";
  for (let x of [0, 1800]) c.fillRect(x, 408, 456, 384);
  c.lineWidth = 5;
  c.strokeStyle = "#faf6de";
  c.strokeRect(1, 1, 2254, 1198);
  c.beginPath();
  c.moveTo(1128, 0);
  c.lineTo(1128, 1200);
  c.stroke();
  for (let j of [0, 1]) {
    c.save();
    if (j) {
      c.translate(2256, 0);
      c.scale(-1, 1);
    }
    c.strokeRect(0, 408, 456, 384);
    c.beginPath();
    c.arc(456, 600, 144, 0, 7);
    c.stroke();
    c.beginPath();
    c.moveTo(0, 72);
    c.arc(126, 600, 570, -1.185, 1.185);
    c.lineTo(0, 1128);
    c.stroke();
    c.restore();
  }
  c.fillStyle = "#0c211d";
  c.beginPath();
  c.arc(1128, 600, 151, 0, 7);
  c.fill();
  c.stroke();
  c.textAlign = "center";
  c.font = "italic 900 134px Arial";
  c.fillStyle = "#82ff61";
  c.fillText("KV", 1128, 649);
  let wood = new T.CanvasTexture(floor);
  wood.colorSpace = T.SRGBColorSpace;
  wood.anisotropy = 8;
  let plane = solid(new T.PlaneGeometry(94, 50), 0xffffff, 47, 0, 25);
  plane.material.map = wood;
  plane.receiveShadow = true;
  plane.rotation.x = -Math.PI / 2;
  box(119, 0.3, 72, 0x142f26, 47, -0.17, 25);
  let stands = [];
  for (let z of [-9, 59]) {
    let first = scene.children.length;
    box(120, 29, 1, 0x192425, 47, 12, z);
    for (let i = 0; i < 6; i++)
      box(
        115,
        1.1,
        1.55,
        i === 5 ? 0x3b7053 : 0x263839,
        47,
        0.65 + 1.24 * i,
        z + (z < 0 ? 1 : -1) * (7 - i),
      );
    for (let i = 0; i < 9; i++)
      box(0.3, 15, 0.3, 0x374540, i * 13 - 5, 14, z + (z < 0 ? 0.6 : -0.6));
    let logo = document.createElement("canvas");
    logo.width = 1024;
    logo.height = 128;
    let g = logo.getContext("2d");
    g.fillStyle = "#15211f";
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = "#79fc66";
    g.font = "italic 900 94px Arial";
    g.textAlign = "center";
    g.fillText("KINETIC   /   EDGE", 512, 99);
    let m = solid(
      new T.PlaneGeometry(37, 4.625),
      0xffffff,
      47,
      12,
      z + (z < 0 ? 1 : -1),
    );
    m.material.map = new T.CanvasTexture(logo);
    m.material.map.colorSpace = T.SRGBColorSpace;
    if (z > 0) m.rotation.y = Math.PI;
    stands.push([z, scene.children.slice(first)]);
  }
  for (let x of [4, 90]) {
    let s = x === 4 ? 1 : -1;
    box(1, 9, 2, 0x1a2e29, x - s * 7, 4.5, 25);
    box(7, 0.45, 0.65, 0x40504c, x - s * 3.5, 9, 25);
    let glass = box(0.13, 3.6, 6, 0xb5ced4, x, 10.8, 25);
    glass.material.transparent = true;
    glass.material.opacity = 0.38;
    for (let z of [22, 28]) box(0.18, 3.6, 0.09, 0xffffff, x, 10.8, z);
    for (let y of [9, 12.6]) box(0.18, 0.1, 6, 0xffffff, x, y, 25);
    solid(
      new T.TorusGeometry(0.76, 0.07, 8, 32),
      0xff5724,
      x + s * 1.22,
      10,
      25,
    ).rotation.x = Math.PI / 2;
    let net = solid(
      new T.CylinderGeometry(0.73, 0.46, 1.2, 12, 4, true),
      0xf3eee1,
      x + s * 1.22,
      9.34,
      25,
    );
    net.material.wireframe = true;
  }
  let ball = solid(new T.SphereGeometry(0.41, 24, 18), 0xf36a1f, 0, 0, 0);
  ball.castShadow = true;
  for (let i = 0; i < 3; i++) {
    let m = new T.Mesh(
      new T.TorusGeometry(0.408, 0.012, 5, 36),
      new T.MeshBasicMaterial({ color: 0x2c1811 }),
    );
    m.rotation.set(i === 1 ? 1.57 : 0, i === 2 ? 1.57 : 0, 0);
    ball.add(m);
  }
  let geo = geometry(buf),
    mats = [kit(image, false), kit(image, true)],
    actors = [];
  const markers=new T.InstancedMesh(new T.SphereGeometry(.085,12,8),
    new T.MeshBasicMaterial(),170);
  markers.frustumCulled=false;
  scene.add(markers);
  const transform=new T.Matrix4();
  return function (t, people, orb, target, mode, yaw, zoom) {
    let focus = mode === 4 ? target : orb || target,
      fx = focus?.[0] ?? 47,
      fy = focus?.[1] ?? 25;
    actors.forEach((a) => (a.group.visible = false));
    markers.count=0;
    people.forEach(({ p, a, pre, next, selected, slot, observed }) => {
      if(observed){
        for(const point of observed){
          if(!point || markers.count>=170)continue;
          const [x,y,z]=point;
          markers.setMatrixAt(markers.count,transform.makeTranslation(x,z,y));
          markers.setColorAt(markers.count++,new T.Color(selected?0xbaff62:p.team?0xffa469:0xffffff));
        }
        return;
      }
      let i = slot;
      if (!actors[i]) {
        actors[i] = athlete(geo, mats);
        scene.add(actors[i].group);
      }
      let o = actors[i];
      o.group.visible = true;
      o.move(p, t, a, pre, next, orb, selected, mode, i);
    });
    markers.instanceMatrix.needsUpdate=true;
    if(markers.instanceColor)markers.instanceColor.needsUpdate=true;
    ball.visible = !!orb;
    if (orb) {
      ball.position.set(orb[0], orb[2] || 2.2 + 1.6 * Math.sin(14 * t), orb[1]);
      ball.rotation.z = 5 * t;
    }
    let ang = yaw + [0.23, 0, fx > 47 ? 1.57 : -1.57, 0, 0.36][mode],
      pitch = [0.49, 0.41, 0.29, 1.569, 0.17][mode],
      dist = [47, 90, 65, 80, 19][mode] / cl(zoom, 0.63, 1.8);
    if (mode === 1 || mode === 3) {
      fx = 47;
      fy = 25;
    }
    if (mode === 0) {
      fx = cl(fx, 17, 77);
      fy = cl(fy, 12, 37);
    }
    let aim = V(fx, mode === 4 ? 3.1 : 2, fy);
    cam.position
      .copy(aim)
      .addScaledVector(
        V(
          Math.sin(ang) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(ang) * Math.cos(pitch),
        ),
        dist,
      );
    for (let [z, parts] of stands)
      for (let obj of parts) obj.visible = (cam.position.z - z) * (25 - z) > 0;
    if (filming) {
      const group = people.reduce((s, o) => s + o.a[0], 0) / people.length;
      aim.set(cl(group, 19, 75), 2, 25);
      cam.position.set(aim.x + 5, 19, 69);
      actors.forEach((o) => {
        o.group.children[1].visible = false;
        o.group.children[2].visible = false;
      });
    }
    cam.lookAt(aim);
    renderer.render(scene, cam);
    if (filming && window.points) {
      const proj = (v) => {
        let p = v.clone().project(cam);
        return [+((p.x + 1) * 50).toFixed(3), +((1 - p.y) * 50).toFixed(3)];
      };
      window.points.push([
        ...people.map((o) => proj(V(o.a[0], 0, o.a[1]))),
        proj(ball.position),
      ]);
    }
  };
}
window.initArena = async (canvas) => {
  let image = new Image();
  image.src = "kit.jpg";
  let [buf] = await Promise.all([
    fetch("body.bin").then((r) => r.arrayBuffer()),
    image.decode(),
  ]);
  window.drawArena = build(canvas, buf, image);
};
