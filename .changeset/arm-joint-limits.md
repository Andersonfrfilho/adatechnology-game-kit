---
'@adatechnology/game-characters-three': minor
'@adatechnology/game-weapons-three': patch
---

Arms bend only as far as a human arm does, in both cameras: `ARM_JOINT_LIMITS` (wrist flexion 80°, extension 70°, radial 20°, ulnar 30°, elbow 150°) with
`wristAnglesOf`, `wristAllowedForearm`, `limitHandToForearm` and `elbowFlexionOf`. The first-person forearm now comes to a held hand from where the wrist
lets it (the elbow a forearm behind the wrist, the shoulder following), instead of from an elbow pinned in the view that bent the wrist at a right angle;
the avatar's reach keeps the same anatomical wrist range (it allowed 74° of sideways bend). The first-person hand's wrist ends at the joint with a ball on
it, so nothing of the hand crosses into the sleeve when the wrist bends. A catalogue test measures every weapon held, fired and reloaded in both cameras.
