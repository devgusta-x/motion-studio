<?php
declare(strict_types=1);
/** Server-side reference for skeleton name normalization; client (SkeletonInspector.js) mirrors this logic for live GLB mapping. */
class SkeletonMapper {
  public static function normalize(string $name): string {
    $n = strtolower($name); $n = str_replace(['_','-',' '], '', $n);
    $map = ['leftupleg'=>'LeftUpLeg','leftleg'=>'LeftLeg','leftfoot'=>'LeftFoot','lefttoebase'=>'LeftToeBase','rightupleg'=>'RightUpLeg','rightleg'=>'RightLeg','rightfoot'=>'RightFoot','righttoebase'=>'RightToeBase','lefthand'=>'LeftHand','leftforearm'=>'LeftForeArm','leftarm'=>'LeftArm','leftshoulder'=>'LeftShoulder','righthand'=>'RightHand','rightforearm'=>'RightForeArm','rightarm'=>'RightArm','rightshoulder'=>'RightShoulder','hips'=>'Hips','spine'=>'Spine','spine1'=>'Spine1','spine2'=>'Spine2','neck'=>'Neck','head'=>'Head'];
    return $map[$n] ?? $name;
  }
}
