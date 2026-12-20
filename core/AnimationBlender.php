<?php
declare(strict_types=1);
/**
 * Documentation/reference of the blending contract implemented live in
 * engine/BoneMasking.js: rest pose -> layers ascending priority ->
 * per-bone slerp/lerp with weight=envelope*maskFeathering, bones outside
 * every mask keep rest pose. Kept server-side so priority rules are
 * testable/documented; execution happens in the browser (WebGL) as required.
 */
class AnimationBlender {
  public const RULES = ['order'=>'priority ascending','rotation'=>'quaternion slerp','position'=>'vector lerp','conflict'=>'higher priority layer slerped last with its weight; weight 1 fully wins','unmasked'=>'rest pose preserved'];
}
