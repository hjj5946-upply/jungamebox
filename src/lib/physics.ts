import type * as planck from "planck-js";

/**
 * planck 의 destroyBody 는 body 가 이 world 소속인지 검사하지 않는다.
 * 다른 world 의 body 를 넘기면 없는 proxy 를 지우려 하다가
 * removeLeaf(undefined) 로 터지므로 소속을 직접 확인한다.
 */
export function safeDestroy(world: planck.World | null, body: planck.Body | null) {
  if (!world || !body) return;
  if (body.getWorld() !== world) return;
  world.destroyBody(body);
}
