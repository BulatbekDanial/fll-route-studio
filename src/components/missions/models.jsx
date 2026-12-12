/**
 * Упрощённые 3D-модели миссий BIOGLOW по фото из Field Setup Guide и инструкциям.
 * Начало координат — центр основания модели на мате, «лицо» модели смотрит в +Z.
 * Размеры приближённые: модели нужны, чтобы видеть препятствия и куда тянуться насадкой.
 *
 * done — пункты протокола, выполненные к текущему моменту прогона (автосчёт), lost — задетые
 * модели. По ним модели меняют вид: флаг опускается, лиана падает, крышка открывается и т. д.
 *
 * Подвижные части обёрнуты в <Body>: в режиме физики это отдельные тела с шарнирами,
 * ползунами, пружинами и защёлками (см. Body в parts.jsx). Механизмы упрощены: где именно
 * стоит резинка или защёлка, сверяйте с инструкциями и правьте joint здесь.
 */
import { memo } from 'react';
import { Ball, Beam, Body, Box, C, Cyl, FrameFlat, FrameXY, Leaf, Minifig, Plate, Post, Ring, Studs, Tube } from './parts.jsx';

// Пружины держат деталь в исходном положении. k — ω² (1/с²), d — 2ζω (1/с): шарнир / ползун
const HOLD = { rest: 0, k: 400, d: 40 };
const HOLD_SLIDE = { rest: 0, k: 8000, d: 180 };

const HALF_PI = Math.PI / 2;
const NONE = new Set();

/* M01: рельсы, дрон, площадка пилота */
const DRONE_AXIS = [-0.728, 0.686, 0]; // вдоль троса вверх, к вершине

function DroneRails({ done = NONE }) {
  return (
    <group>
      <Box s={[40, 32, 48]} p={[-262, 16, 0]} c={C.red} />
      <Box s={[24, 14, 48]} p={[-270, 39, 0]} c={C.red} />
      <Studs nx={3} nz={6} p={[-270, 46, 0]} c={C.red} />
      {/* тросы буквой «Λ»: от пилота вверх к вершине и вниз к красному блоку (как в RGR) */}
      {[-16, 16].map((z) => (
        <Tube key={z} pts={[[262, 10, z], [0, 215, z], [-262, 32, z]]} rad={1.6} c={C.black} nc />
      ))}
      {/* дрон стоит у пилота на мате; толкнули вверх по тросу — «запуск» уносит его к вершине */}
      <Body
        name="drone"
        joint={{ type: 'prismatic', axis: DRONE_AXIS, limits: [0, 265], latch: { at: 35, rest: 262 } }}
        position={done.has('drone') ? DRONE_AXIS.map((a) => a * 262) : [0, 0, 0]}
      >
        <group position-x={196}>
          <Box s={[16, 24, 16]} p={[0, 12, 0]} c={C.transBlue} o={0.65} />
          <Box s={[60, 5, 14]} p={[0, 34, 0]} c={C.white} />
          <Box s={[14, 5, 60]} p={[0, 34, 0]} c={C.white} />
          {[[-24, -24], [24, -24], [-24, 24], [24, 24]].map(([x, z]) => (
            <Cyl key={`${x}${z}`} rad={11} h={5} p={[x, 39, z]} c={C.black} />
          ))}
        </group>
      </Body>
      <Cyl rad={34} h={8} p={[262, 4, 0]} c={C.darkGrey} />
      <Box s={[16, 10, 18]} p={[256, 13, -6]} c={C.azure} />
      <Minifig p={[262, 8, 6]} torso={C.white} legs={C.black} hat={C.white} />
      <Cyl rad={2} h={36} p={[290, 22, 10]} r={[0, 0, HALF_PI]} c={C.tan} />
    </group>
  );
}

/* M01: карта LiDAR — откидная модель у зоны съёмки */
function LidarMap({ done = NONE }) {
  const flipped = done.has('lidar');
  return (
    <Body name="map" rotation-x={flipped ? Math.PI : 0} position-y={flipped ? 41 : 0}>
      <Box s={[64, 28, 52]} p={[0, 14, 0]} c={C.darkGrey} />
      <Box s={[56, 6, 44]} p={[0, 31, 0]} c={C.lightGrey} />
      <Plate nx={4} nz={3} p={[4, 34, 0]} c={C.green} />
      <Ball rad={3.5} p={[4, 41, 0]} c={C.red} />
      <Box s={[10, 2, 12]} p={[14, 38, 8]} c={C.brown} />
      <Cyl rad={2} h={30} p={[-44, 16, 0]} r={[0, 0, HALF_PI]} c={C.tan} />
      <Box s={[6, 12, 12]} p={[-60, 16, 0]} c={C.tan} />
    </Body>
  );
}

/* M02: стебель с семенными коробочками */
function SeedStalk({ done = NONE }) {
  // семена лежат на полочках перед стеблем: сбить — и они падают на мат
  const seeds = [
    [-34, 128, 16],
    [40, 128, 16],
    [6, 92, 16],
  ];
  return (
    <group>
      <FrameFlat w={56} d={40} p={[0, 4, 0]} c={C.lightGrey} />
      <Beam n={5} p={[0, 8, 24]} c={C.darkGrey} />
      <Beam n={5} p={[0, 8, -24]} c={C.darkGrey} />
      <Post h={92} p={[0, 50, -14]} c={C.lime} />
      <Box s={[30, 56, 7]} p={[6, 112, -6]} r={[0, 0, -0.45]} c={C.lime} />
      <Box s={[7, 92, 7]} p={[24, 168, -2]} r={[0, 0, -0.35]} c={C.yellow} />
      <Box s={[26, 7, 7]} p={[40, 210, -2]} c={C.yellow} />
      <Tube pts={[[-34, 128, 6], [-56, 178, -6], [-10, 228, -16], [30, 212, -4]]} rad={3} c={C.lime} nc />
      <Tube pts={[[40, 128, 6], [62, 172, 0], [50, 205, -4]]} rad={3} c={C.lime} nc />
      {seeds.map(([x, y, z]) => (
        <Box key={`peg${x}`} s={[14, 4, 12]} p={[x, y - 12, z]} c={C.lime} />
      ))}
      {!done.has('seeds') &&
        seeds.map((p, i) => (
          <Body key={p.join()} name={`seed${i + 1}`} tag="seed" position={p}>
            <Cyl rad={10} h={16} r={[HALF_PI, 0, 0]} c={C.brown} shape="box" />
            <Ring rad={7} t={2.4} p={[0, 0, 10]} c={C.tan} nc />
          </Body>
        ))}
      <Box s={[10, 3, 6]} p={[-8, 150, 0]} r={[0, 0, 0.6]} c={C.lime} />
      <Box s={[10, 3, 6]} p={[34, 160, 0]} r={[0, 0, -0.6]} c={C.lime} />
    </group>
  );
}

/* M03: камень с исследовательскими флагами. Флаг на шарнире: толкнули спереди — лёг назад */
const FLAG = { type: 'revolute', anchor: [0, 0, 0], axis: [-1, 0, 0], limits: [0, 1.4], spring: HOLD, latch: { at: 0.45, rest: 1.35 } };
/** Рычаг-кнопка: робот вдавливает его назад (−Z модели), он снимает защёлку механизма. */
const LEVER = { type: 'prismatic', axis: [0, 0, -1], limits: [0, 15], friction: 8 };

function Rock({ done = NONE }) {
  const down = done.has('flag');
  return (
    <group>
      <Beam n={15} p={[0, 4, 30]} c={C.lime} />
      <Beam n={15} p={[0, 4, -30]} c={C.lime} />
      <Box s={[7.4, 7.4, 60]} p={[-58, 4, 0]} c={C.lime} />
      <Box s={[7.4, 7.4, 60]} p={[58, 4, 0]} c={C.lime} />
      <Box s={[92, 24, 50]} p={[0, 20, 0]} c={C.lightGrey} />
      <Box s={[70, 14, 36]} p={[0, 39, 0]} c={C.darkGrey} />
      <Plate nx={3} nz={2} p={[-32, 32, 16]} c={C.green} />
      <Box s={[16, 3, 8]} p={[24, 47, 6]} c={C.transGreen} o={0.85} />
      <Box s={[8, 9, 10]} p={[-8, 50, 2]} c={'#8b8b4f'} />
      {/* исследовательские флаги: при выполнении ложатся */}
      <Body name="flagR" joint={FLAG} position={[52, 25, 18]} rotation-x={down ? -1.35 : 0}>
        <Post h={70} p={[0, 35, 0]} c={C.red} />
        <Box s={[7.4, 34, 7.4]} p={[-6, 79, 0]} r={[0, 0, 0.5]} c={C.red} />
      </Body>
      <Post h={64} p={[60, 36, -24]} c={C.lightGrey} />
      <Box s={[24, 24, 16]} p={[50, 12, 32]} c={C.black} />
    </group>
  );
}

/* M04: гнездо из трёх сегментов с листьями и петлями */
function NestSegment({ p, ry, leaf = true, body = null }) {
  const leafNode = <Leaf len={78} wid={26} p={[0, 22, -16]} c={C.green} />;
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box s={[56, 14, 40]} p={[0, 7, 0]} c={C.lightGrey} />
      <Plate nx={7} nz={5} p={[0, 14, 0]} c={C.green} h={4} studs={false} />
      <Box s={[50, 4, 34]} p={[0, 20, 0]} c={'#5fbf4a'} />
      {leaf && (body ? <Body name={body}>{leafNode}</Body> : leafNode)}
      <Tube pts={[[-8, 24, -18], [-14, 60, -24], [-6, 96, -18], [6, 96, -18], [14, 60, -24], [8, 24, -18]]} rad={2.4} c={'#c8956a'} nc />
      <Box s={[14, 10, 6]} p={[0, 28, -20]} c={C.black} />
    </group>
  );
}

function Nest({ done = NONE }) {
  const removed = done.has('leaf1'); // листья сняты с боковых сегментов
  return (
    <group>
      <NestSegment p={[0, 0, 0]} ry={0} />
      <NestSegment p={[-62, 0, 26]} ry={-0.75} leaf={!removed} body="leafL" />
      <NestSegment p={[62, 0, 26]} ry={0.75} leaf={!removed} body="leafR" />
    </group>
  );
}

/* M05: корни у дальнего борта */
function Roots({ done = NONE }) {
  return (
    <group>
      <FrameXY w={40} h={56} p={[-24, 28, -12]} ry={HALF_PI} c={C.lightGrey} />
      <Box s={[44, 22, 40]} p={[16, 11, 4]} c={C.brown} />
      <Box s={[22, 34, 40]} p={[38, 16, 4]} r={[0, 0, -0.45]} c={C.brown} />
      <Box s={[18, 10, 14]} p={[12, 26, 16]} c={C.green} />
      <Box s={[18, 10, 14]} p={[22, 18, 22]} c={C.green} />
      <Post h={92} p={[6, 70, -6]} r={[0, 0, 0.12]} c={C.brown} />
      <Post h={92} p={[6, 70, 6]} r={[0, 0, 0.12]} c={C.brown} />
      <Box s={[7.4, 60, 7.4]} p={[-12, 126, 0]} r={[0, 0, 0.6]} c={C.brown} />
      <Beam n={7} p={[-6, 108, 10]} c={C.green} />
      {/* красные ручки толкают корень назад, через границу леса */}
      <Body name="root" joint={{ type: 'prismatic', axis: [0, 0, -1], limits: [0, 40], friction: 8 }} position-z={done.has('root') ? -40 : 0}>
        <Box s={[36, 6, 6]} p={[-30, 112, 16]} c={C.red} />
        <Ball rad={7} p={[-50, 112, 16]} c={C.red} />
        <Box s={[32, 6, 6]} p={[-22, 70, 16]} c={C.red} />
        <Ball rad={7} p={[-40, 70, 16]} c={C.red} />
      </Body>
      <Tube pts={[[-14, 140, 0], [-18, 160, -6], [-10, 176, -16], [4, 182, -26]]} rad={4.5} c={C.darkBrown} />
      {/* выдвинутый корень тянется через дальний борт */}
      {done.has('root') && <Tube pts={[[4, 182, -26], [24, 160, -50], [40, 120, -70], [52, 90, -84]]} rad={4.5} c={C.darkBrown} />}
    </group>
  );
}

/* M06 + M07: гнездо муравьёв и мицелий */
function Leafcutter({ done = NONE }) {
  const leaves = [
    [-92, C.white],
    [-80, C.yellow],
    [-68, C.orange],
    [-56, C.green],
  ];
  return (
    <group>
      <Box s={[110, 4, 70]} p={[-60, 2, 0]} c={C.white} />
      <Box s={[100, 40, 56]} p={[-60, 24, -4]} c={C.tan} />
      <Box s={[40, 26, 58]} p={[-60, 15, -4]} c={C.black} />
      <Box s={[100, 10, 30]} p={[-60, 48, -10]} c={C.darkTan} />
      <Box s={[100, 3, 8]} p={[-60, 45, 19]} c={C.green} />
      {leaves.map(([x, color]) => (
        <group key={x}>
          <Post h={16} p={[x, 58, -8]} c={C.darkBrown} t={4} />
          <Ball rad={1} s={[3.5, 26, 10]} p={[x, 86, -8]} c={color} />
        </group>
      ))}
      <Cyl rad={13} h={6} p={[-60, 16, 28]} r={[HALF_PI, 0, 0]} c={C.lightGrey} />
      <Cyl rad={8} h={6} p={[-44, 16, 28]} r={[HALF_PI, 0, 0]} c={C.tan} />
      <Box s={[10, 5, 40]} p={[-60, 3, 50]} c={C.white} />
      {/* муравей на рейке: при выполнении доезжает до гнезда */}
      <Body name="ant" joint={{ type: 'prismatic', axis: [0, 0, -1], limits: [0, 28], friction: 8 }} position-z={done.has('fragments') ? -28 : 0}>
        <Box s={[28, 8, 22]} p={[-60, 4, 66]} c={C.red} />
        {[-0.5, 0, 0.5].map((a) => (
          <Box key={a} s={[34, 3, 3]} p={[-60, 11, 66]} r={[0, a, 0]} c={C.black} />
        ))}
        <Box s={[14, 10, 14]} p={[-60, 15, 66]} c={C.black} />
        <Ball rad={10} p={[-60, 28, 66]} c={C.red} />
        <Ball rad={1} s={[14, 3, 7]} p={[-46, 20, 74]} c={C.green} />
      </Body>

      <Box s={[60, 14, 50]} p={[55, 7, 0]} c={C.lightGrey} />
      {[[40, 18], [40, -18], [70, 18], [70, -18]].map(([x, z]) => (
        <Post key={`${x}${z}`} h={110} p={[x, 62, z]} c={C.white} />
      ))}
      <Box s={[40, 7.4, 44]} p={[55, 118, 0]} c={C.white} />
      <Box s={[8, 30, 8]} p={[55, 100, 22]} c={C.red} />
      {/* мицелий: рука тянется назад, через дальний борт к корню соседнего стола */}
      <Body name="mycelium" joint={{ type: 'prismatic', axis: [0, 0, -1], limits: [0, 40], friction: 8 }} position-z={done.has('extended') ? -40 : 0}>
        <Box s={[7.4, 7.4, 96]} p={[48, 96, -44]} r={[-0.35, 0, 0]} c={C.white} />
        <Box s={[7.4, 7.4, 96]} p={[66, 96, -44]} r={[-0.35, 0, 0]} c={C.white} />
        <Box s={[30, 6, 6]} p={[57, 80, -90]} c={C.red} />
        <Ball rad={7} p={[76, 80, -90]} c={C.red} />
      </Body>
      <Post h={90} p={[90, 45, -22]} c={C.lightGrey} />
    </group>
  );
}

/* M08 + M09: дерево с исследовательской платформой и лианой */
function Tree({ done = NONE }) {
  const raised = done.has('platform') ? 30 : 0;
  return (
    <group>
      <Box s={[84, 10, 60]} p={[0, 5, -20]} c={C.darkBrown} />
      <Box s={[70, 8, 8]} p={[0, 18, 15]} c={C.red} />
      <Body name="vineLever" joint={{ ...LEVER, limits: [0, 12] }}>
        <Box s={[50, 8, 10]} p={[10, 26, 22]} c={C.yellow} />
      </Body>
      <Ball rad={7} p={[-40, 18, 15]} c={C.red} />
      <Ball rad={7} p={[40, 18, 15]} c={C.red} />
      <Box s={[50, 230, 44]} p={[-5, 125, -25]} c={C.brown} />
      <Post h={200} p={[24, 110, -10]} c={C.darkBrown} t={16} />
      <Box s={[7.4, 80, 7.4]} p={[-34, 262, -25]} r={[0, 0, 0.6]} c={C.brown} />
      <Box s={[7.4, 80, 7.4]} p={[26, 266, -20]} r={[0, 0, -0.6]} c={C.brown} />
      <Cyl rad={40} h={6} p={[-52, 292, -20]} c={C.green} />
      <Cyl rad={34} h={6} p={[2, 302, -34]} c={C.lime} />
      <Cyl rad={38} h={6} p={[52, 294, -14]} c={C.green} />
      <Cyl rad={30} h={6} p={[-18, 298, 14]} c={C.darkGreen} />
      {!done.has('seed') && (
        <Body name="seed" tag="seed">
          <Box s={[10, 8, 10]} p={[-20, 306, 26]} c={C.orange} />
        </Body>
      )}
      {/* платформу поднимают снизу, наверху она защёлкивается */}
      <Body name="platform" joint={{ type: 'prismatic', axis: [0, 1, 0], limits: [0, 30], latch: { at: 22, rest: 30 } }} position-y={raised}>
        <Box s={[100, 6, 70]} p={[0, 110, 40]} c={C.tan} />
        <Box s={[100, 10, 3]} p={[0, 119, 74]} c={C.darkTan} />
        <Box s={[3, 10, 70]} p={[-49, 119, 40]} c={C.darkTan} />
        <Box s={[3, 10, 70]} p={[49, 119, 40]} c={C.darkTan} />
        <Minifig p={[-30, 113, 38]} torso={C.darkGreen} hat={C.darkBrown} />
        <Minifig p={[10, 113, 52]} torso={C.brown} />
        <Minifig p={[34, 113, 30]} torso={C.green} hat={C.darkGreen} />
      </Body>
      <Box s={[7.4, 96, 7.4]} p={[-40, 60, 44]} r={[0, 0, 0.5]} c={C.lightGrey} />
      <Box s={[7.4, 96, 7.4]} p={[40, 60, 44]} r={[0, 0, -0.5]} c={C.lightGrey} />
      <Beam n={12} p={[0, 104, 62]} c={C.lightGrey} />
      {done.has('vine') ? (
        <Tube pts={[[70, 5, 40], [62, 5, 80], [76, 5, 120], [64, 5, 160], [72, 5, 190]]} rad={5} c={C.tan} />
      ) : (
        // лиана держится за дерево; вдавили жёлтый рычаг — падает вперёд на мат
        <Body
          name="vine"
          joint={{ type: 'revolute', anchor: [70, 6, 30], axis: [1, 0, 0], limits: [0, 1.5], spring: HOLD, latch: { at: 8, rest: 1.5, by: 'vineLever' } }}
        >
          <Tube pts={[[30, 180, -5], [62, 168, 10], [76, 130, 20], [56, 100, 30], [80, 62, 30], [74, 20, 30], [70, 6, 30]]} rad={5} c={C.tan} />
        </Body>
      )}
      {/* фотоловушка: при установке опускается к стволу */}
      <Box s={[12, 12, 10]} p={done.has('camera') ? [-40, 70, 30] : [-62, 160, 6]} c={C.black} />
    </group>
  );
}

/* M10: домик паука */
function SpiderHabitat({ lost = NONE }) {
  const legs = [-0.7, -0.25, 0.25, 0.7];
  return (
    <Body name="habitat" rotation-z={lost.has('spider') ? 0.45 : 0}>
      <Box s={[40, 7.4, 20]} p={[-30, 4, 0]} c={C.green} />
      <Box s={[16, 7.4, 14]} p={[-42, 4, 9]} c={C.lime} />
      {[-12, 24, 60].map((x) => (
        <Post key={x} h={76} p={[x, 42, 0]} c={C.white} />
      ))}
      {[8, 42, 78].map((y) => (
        <Box key={y} s={[80, 7.4, 7.4]} p={[24, y, 0]} c={C.white} />
      ))}
      <Post h={76} p={[-28, 42, 7]} c={C.brown} />
      <Box s={[72, 7.4, 7.4]} p={[6, 84, 8]} r={[0, 0, -0.12]} c={C.brown} />
      <Ball rad={6} p={[24, 46, 6]} c={C.black} />
      <Ball rad={7} p={[24, 57, 6]} c={C.black} />
      {legs.map((a) => (
        <Box key={a} s={[32, 2, 2]} p={[24, 46, 7]} r={[0, 0, a]} c={C.black} nc />
      ))}
    </Body>
  );
}

/* M10: домик улитки */
function SnailHabitat({ lost = NONE }) {
  return (
    <Body name="habitat" rotation-x={lost.has('snail') ? 0.4 : 0}>
      <Box s={[44, 8, 16]} p={[10, 4, 12]} c={C.lightGrey} />
      <Box s={[30, 8, 16]} p={[-10, 4, -8]} c={C.darkGrey} />
      <Cyl rad={11} h={8} p={[16, 14, 12]} r={[HALF_PI, 0, 0]} c={C.lightGrey} />
      <Box s={[86, 7.4, 7.4]} p={[-8, 40, 6]} r={[0, 0, -0.95]} c={C.lime} />
      <Box s={[96, 7.4, 7.4]} p={[-10, 42, -6]} r={[0, 0, -0.95]} c={C.brown} />
      <Cyl rad={16} h={4} p={[-34, 82, 12]} r={[HALF_PI, 0, 0]} c={C.yellow} />
      <Cyl rad={16} h={4} p={[-34, 82, -12]} r={[HALF_PI, 0, 0]} c={C.yellow} />
      <Box s={[12, 10, 14]} p={[-36, 86, 0]} c={C.orange} />
    </Body>
  );
}

/* M11: окно в прошлое */
function WindowPast({ done = NONE }) {
  const open = done.has('cover');
  return (
    <group>
      <Box s={[92, 64, 72]} p={[0, 32, -6]} c={C.brown} />
      <Box s={[6, 60, 70]} p={[-48, 30, -6]} c={C.darkBrown} />
      <Box s={[6, 60, 70]} p={[48, 30, -6]} c={C.darkBrown} />
      <Plate nx={12} nz={10} p={[0, 64, -4]} c={C.green} />
      <Cyl rad={6} h={40} p={[14, 88, -10]} c={C.green} />
      <Cyl rad={10} h={4} p={[18, 112, -12]} c={C.magenta} />
      <Cyl rad={4} h={26} p={[-20, 80, -14]} r={[0.5, 0, 0.4]} c={C.magenta} />
      <Box s={[30, 3, 30]} p={[-6, 98, -22]} r={[0, 0.5, 0]} c={C.lavender} />
      <Cyl rad={3} h={14} p={[-38, 74, 10]} c={C.white} />
      <Cyl rad={9} h={4} p={[-38, 82, 10]} c={C.azure} />
      <Ball rad={4} p={[30, 72, 20]} c={C.red} />
      {/* крышка корней: при выполнении лежит на мате перед окном */}
      {open ? (
        <>
          <Box s={[96, 5, 72]} p={[0, 2.5, 74]} c={C.brown} />
          <Box s={[96, 8, 8]} p={[0, 6, 112]} c={C.red} />
        </>
      ) : (
        // крышка на петле у нижнего края: вдавили красный рычаг сбоку — откинулась вперёд на мат
        <Body name="cover" joint={{ type: 'revolute', anchor: [0, 1, 40], axis: [1, 0, 0], limits: [0, 1.72], spring: HOLD, latch: { at: 10, rest: 1.7, by: 'lever' } }}>
          <Box s={[96, 72, 5]} p={[0, 36, 34]} r={[-0.18, 0, 0]} c={C.brown} />
          <Box s={[96, 8, 8]} p={[0, 72, 30]} c={C.red} />
          <Box s={[24, 18, 3]} p={[24, 56, 40]} c={C.black} nc />
        </Body>
      )}
      <Body name="lever" joint={LEVER}>
        <Box s={[8, 8, 30]} p={[-52, 64, -10]} c={C.red} />
      </Body>
      <Box s={[12, 22, 12]} p={[-60, 48, -28]} c={C.tan} />
    </group>
  );
}

/* M12: старое дерево, обруч-стяжка */
function ForestElder() {
  return (
    <group>
      <Cyl rad={42} h={8} p={[0, 4, 0]} c={C.green} />
      <Cyl rad={18} h={6} p={[0, 11, 0]} c={C.lightGrey} />
      <Tube pts={[[0, 10, 0], [4, 70, -4], [-6, 130, 0], [10, 190, 6], [30, 215, 0]]} rad={9} c={C.tan} />
      <Tube pts={[[-6, 130, 0], [-28, 170, -6], [-34, 205, 0]]} rad={7} c={C.tan} />
      <Cyl rad={26} h={8} p={[30, 222, 0]} c={C.green} />
      <Cyl rad={22} h={8} p={[-34, 210, 0]} c={C.lime} />
      <Box s={[8, 3, 8]} p={[30, 228, 6]} c={C.yellow} />
      <Ring rad={32} t={4} p={[-36, 50, 0]} r={[0, HALF_PI, 0]} c={C.red} />
      <Box s={[3, 46, 3]} p={[-20, 60, 6]} c={C.darkGrey} />
    </group>
  );
}

/* M12: трость лежит на мате */
function Cane({ done = NONE }) {
  return (
    // поднятая трость поворачивается вокруг дальнего конца и опирается на дерево
    <Body
      name="cane"
      joint={{ type: 'revolute', anchor: [0, 4, 0], axis: [0, 0, 1], limits: [0, 1.15], latch: { at: 0.7, rest: 1.1 }, ignoreStatic: true }}
      position-x={-50}
      rotation-z={done.has('cane') ? 1.1 : 0}
    >
      <group position-x={50}>
        <Beam n={9} p={[-14, 4, 0]} c={C.green} />
        <Box s={[30, 7.4, 7.4]} p={[36, 4, 0]} c={C.brown} />
        <Box s={[14, 6, 6]} p={[52, 6, 6]} r={[0, 0.6, 0]} c={C.brown} />
        <Box s={[14, 6, 6]} p={[52, 6, -6]} r={[0, -0.6, 0]} c={C.brown} />
      </group>
    </Body>
  );
}

/* M12: столб для стяжки */
function StakePost({ done = NONE }) {
  return (
    <group>
      <Box s={[24, 7.4, 30]} p={[0, 4, 4]} c={C.darkGrey} />
      <Post h={44} p={[0, 22, -10]} c={C.lightGrey} />
      <Box s={[16, 10, 12]} p={[0, 46, -10]} c={C.red} />
      {done.has('tie') && <Ring rad={12} t={3} p={[0, 30, -10]} r={[HALF_PI, 0, 0]} c={C.red} />}
    </group>
  );
}

/* Каркас взаимозаменяемых моделей M13–M15 */
function DockShell({ h = 100, color = C.black }) {
  return (
    <group>
      <Box s={[160, 6, 120]} p={[0, 3, 0]} c={C.darkGrey} />
      <FrameXY w={160} h={h} p={[0, h / 2, 56]} c={color} />
      <FrameXY w={160} h={h} p={[0, h / 2, -56]} c={color} />
      <FrameXY w={112} h={h} p={[76, h / 2, 0]} ry={HALF_PI} c={color} />
      <FrameXY w={112} h={h} p={[-76, h / 2, 0]} ry={HALF_PI} c={color} />
    </group>
  );
}

/* M13: ключевой вид */
function Keystone({ done = NONE }) {
  const up = done.has('keystone') ? 24 : 0; // молодые деревья поднимаются
  return (
    <group>
      <DockShell h={100} />
      <Beam n={15} p={[0, 104, 50]} c={C.green} />
      <Beam n={15} p={[0, 104, -50]} c={C.green} />
      <Box s={[7.4, 54, 7.4]} p={[-40, 116, 0]} r={[0, 0, 0.5]} c={C.brown} />
      <Box s={[7.4, 54, 7.4]} p={[30, 116, 0]} r={[0, 0, 0.5]} c={C.brown} />
      {[[-30, 136, 8, C.green], [-22, 132, -8, C.lime], [40, 136, 8, C.green], [48, 132, -8, C.lime]].map(([x, y, z, c]) => (
        <Cyl key={`${x}${z}`} rad={16} h={6} p={[x, y + up, z]} r={[HALF_PI, 0, 0]} c={c} />
      ))}
      {done.has('keystone') && (
        <group position={[0, 108, 0]}>
          <Box s={[24, 14, 16]} p={[0, 7, 0]} c={C.orange} />
          <Ball rad={7} p={[14, 16, 0]} c={C.orange} />
        </group>
      )}
      <Box s={[16, 8, 8]} p={[-70, 108, 50]} c={C.yellow} />
      <Box s={[16, 8, 8]} p={[70, 108, -50]} c={C.yellow} />
      <Box s={[40, 30, 30]} p={[0, 40, 0]} c={C.lightGrey} />
    </group>
  );
}

/* M14: станция пересадки */
function SeedStation({ done = NONE }) {
  return (
    <group>
      <DockShell h={84} />
      <Box s={[150, 7.4, 7.4]} p={[0, 88, 52]} c={C.brown} />
      <Box s={[150, 7.4, 7.4]} p={[0, 88, -52]} c={C.brown} />
      {[-60, -36, -12, 12, 36, 60].map((x) => (
        <Box key={x} s={[7.4, 7.4, 100]} p={[x, 94, 0]} c={C.brown} />
      ))}
      <Box s={[10, 10, 10]} p={[-10, 80, 0]} c={C.darkGreen} />
      <Box s={[10, 10, 10]} p={[10, 80, 0]} c={C.darkGreen} />
      <Box s={[24, 24, 24]} p={[40, 30, 40]} c={C.lightGrey} />
      <Beam n={12} p={[20, 20, 56]} c={C.green} />
      {done.has('inside') && [-40, -14, 14, 40].map((x) => <Ball key={x} rad={9} p={[x, 9, -20]} c={C.brown} />)}
    </group>
  );
}

/* M15: здание с навесом, фонарём и компостным люком */
function Biocentric({ done = NONE }) {
  const canopy = done.has('canopy') ? 30 : 0;
  return (
    <group>
      <Box s={[150, 6, 112]} p={[0, 3, 0]} c={C.darkGrey} />
      <Box s={[140, 80, 104]} p={[0, 46, 0]} c={C.tan} />
      <FrameXY w={104} h={86} p={[-72, 46, 0]} ry={HALF_PI} c={C.lime} />
      <FrameXY w={70} h={50} p={[-30, 30, 54]} c={C.lime} />
      <Box s={[20, 24, 2]} p={[20, 48, 53]} c={C.transBlue} o={0.8} />
      <Box s={[20, 24, 2]} p={[46, 48, 53]} c={C.transBlue} o={0.8} />
      <Plate nx={10} nz={8} p={[-25, 86, -10]} c={C.black} />
      <Box s={[8, 8, 12]} p={[0, 95, 0]} c={C.azure} />
      {/* гнездовой навес поднимается */}
      <Body name="canopy" joint={{ type: 'prismatic', axis: [0, 1, 0], limits: [0, 30], latch: { at: 22, rest: 30 } }} position-y={canopy}>
        <Box s={[60, 6, 6]} p={[-40, 92, -16]} c={C.red} />
        <Box s={[60, 6, 6]} p={[-40, 92, -56]} c={C.red} />
        <Box s={[6, 6, 40]} p={[-70, 92, -36]} c={C.red} />
      </Body>
      {/* световой фонарь задвигается внутрь */}
      <Body
        name="skylight"
        joint={{ type: 'prismatic', axis: [0, -1, 0], limits: [0, 6], spring: HOLD_SLIDE, latch: { at: 4, rest: 6 } }}
        position-y={done.has('skylight') ? -6 : 0}
      >
        <Plate nx={7} nz={7} p={[40, 86, -16]} c={C.lime} />
      </Body>
      <Cyl rad={4} h={4} p={[30, 92, -10]} c={C.yellow} />
      <Cyl rad={4} h={4} p={[52, 92, -24]} c={C.yellow} />
      <Box s={[36, 6, 6]} p={[-20, 62, 56]} c={C.red} />
      <Ball rad={7} p={[-40, 62, 56]} c={C.red} />
      <Body name="hatchLever" joint={LEVER}>
        <Box s={[36, 6, 6]} p={[58, 30, 56]} c={C.red} />
        <Ball rad={7} p={[38, 30, 56]} c={C.red} />
      </Body>
      {/* компостный люк: стоит у стены, вдавили красную ручку над ним — открылся на мат */}
      <Body
        name="hatch"
        joint={{ type: 'revolute', anchor: [0, 0, 0], axis: [1, 0, 0], limits: [0, 1.55], spring: HOLD, latch: { at: 10, rest: 1.55, by: 'hatchLever' } }}
        position={[45, 2, 58]}
        rotation-x={done.has('hatch') ? 1.55 : 0}
      >
        <Box s={[44, 20, 4]} p={[0, 10, -2]} c={C.darkTan} />
      </Body>
    </group>
  );
}

export const MODELS = {
  droneRails: memo(DroneRails),
  lidarMap: memo(LidarMap),
  seedStalk: memo(SeedStalk),
  rock: memo(Rock),
  nest: memo(Nest),
  roots: memo(Roots),
  leafcutter: memo(Leafcutter),
  tree: memo(Tree),
  spiderHabitat: memo(SpiderHabitat),
  snailHabitat: memo(SnailHabitat),
  windowPast: memo(WindowPast),
  forestElder: memo(ForestElder),
  cane: memo(Cane),
  post: memo(StakePost),
  keystone: memo(Keystone),
  seedStation: memo(SeedStation),
  biocentric: memo(Biocentric),
};

/** Высота моделей — для подписей над ними. */
export const MODEL_HEIGHT = {
  droneRails: 60,
  lidarMap: 45,
  seedStalk: 230,
  rock: 120,
  nest: 100,
  roots: 190,
  leafcutter: 125,
  tree: 310,
  spiderHabitat: 90,
  snailHabitat: 100,
  windowPast: 115,
  forestElder: 235,
  cane: 15,
  post: 52,
  keystone: 145,
  seedStation: 100,
  biocentric: 100,
};
