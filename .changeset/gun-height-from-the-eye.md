---
'@adatechnology/game-contracts': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-weapons-three': patch
---

In third person a gun brought to the eye is held with its sights on the eye's line, by its class of grip. `HoldFrame.eye` lends the body's eye and `HandTargets.aim` tells the body how far the gun is brought up: the avatar raises the weapon side's shoulder under the stock and brings the head down and over onto it (`AIM_POSE`), and `placeOnBody` takes the bore's height from the eye (`boreUnderEye`, `shoulderedBoreHeight`): a shouldered gun aimed has its bore its sights' height plus 2 cm under the eye and, held ready, 6 cm lower with the stock still in the shoulder (an M4 17.5 cm under the eye instead of 20.1, a Remington 870 13.6 instead of 20.1); a handgun or a short gun comes before the eye with the arms out; a gun carried at the hip stays there. All scaled by the body's arm reach.
