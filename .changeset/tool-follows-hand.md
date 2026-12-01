---
'@adatechnology/game-contracts': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-weapons-three': patch
---

A blade, a club or a tool now stays closed in the fist through the whole blow, in both cameras. The arm stops where a person's does (the wrist turns only so far), and the
tool used to keep the turn the arm could not follow, so it spun loose in the hand (30 to 96 degrees in third person) and the brass knuckles stayed behind the punch (25 to 48 cm).
`HandSeat` (game-contracts, the second argument of `ModuleHost.setHandTargets`) tells the module where the hands really ended; the room reads it from the body
(`RoomAvatar.reached`, from `createPlayerAvatar`'s new `reached`) in third person and from the first-person arms (`RoomFirstPersonArms.handPose`) in first person,
the weapons module moves a tool rigid in the hand (`melee`, `tool`) with it, and the body reaches again for the other hand. Aimed weapons keep their aim.
The axe, the pickaxe and the spear are held with both hands; the bat's windup goes back over the right shoulder instead of through the face, and the shovel's swing
stays within the left arm's reach. `game-test-room` takes the first-person layer pass out of `room.ts` (`first-person-layer.ts`).
