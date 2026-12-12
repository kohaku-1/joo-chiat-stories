// Real-world layout of Koon Seng Road, in metres. Every world module uses these.
//
// Axes: x runs along the street (left to right as you face the houses),
// y is up, z points out of the facade towards the road. The facade of the
// house row sits on z = 0 and the ground is y = 0.
//
// The AR target (public/targets/koon-seng-facade.jpg) is the upper floor of
// two real houses, straightened from a photo. Its corners in this frame are
// listed in TARGET so AR content lines up with the real windows.

export const HOUSE_W = 5.6; // frontage of one terrace house
export const GROUND_H = 3.4; // ground floor, up to the first-floor ledge
export const UPPER_H = 3.6; // first-floor ledge up to the bracket (modillion) band
export const CORNICE_H = 0.95; // bracket band + frieze up to the eaves
export const FACADE_H = GROUND_H + UPPER_H + CORNICE_H; // ~7.95 m to the eaves
export const ROOF_PITCH = 0.42; // radians, clay-tile roof sloping back

export const YARD_D = 2.6; // front yard depth, facade to front wall
export const WALL_H = 1.1; // front boundary wall
export const PILLAR_H = 1.7; // gate pillars (with a globe lamp on top today)
export const PAVE_D = 1.6; // pavement in front of the walls
export const KERB_Z = YARD_D + PAVE_D; // 4.2: kerb line
export const ROAD_W = 6.8; // two lanes
export const ROAD_MID_Z = KERB_Z + ROAD_W / 2; // centre line of the road
export const FAR_KERB_Z = KERB_Z + ROAD_W; // opposite kerb (walk mode)
export const FAR_FACADE_Z = FAR_KERB_Z + PAVE_D + YARD_D; // opposite facade (walk mode)

// Lanes keep moving things apart so nothing walks through anything else.
// Each lane is a line of constant z; things move along x.
export const LANES = {
  paveNear: YARD_D + 0.55, // pavement, walking left to right
  paveNearBack: YARD_D + 1.15, // pavement, walking right to left
  roadNear: KERB_Z + ROAD_W * 0.27, // vehicles heading left to right
  roadFar: KERB_Z + ROAD_W * 0.73, // vehicles heading right to left
  paveFar: FAR_KERB_Z + 0.55,
  paveFarBack: FAR_KERB_Z + 1.05,
};

// Window centres on the upper floor of one house, as fractions of HOUSE_W
// (measured from the straightened photo: three arched French windows).
export const WINDOW_U = [0.135, 0.43, 0.715];
export const WINDOW_W = 0.62; // opening width (m)
export const WINDOW_H = 2.25; // opening height including the fanlight arch (m)

// AR target: two houses side by side (x from -HOUSE_W to +HOUSE_W), from just
// below the first-floor ledge to the eaves.
export const TARGET = {
  url: '/targets/koon-seng-facade.jpg',
  printUrl: '/targets/koon-seng-facade-print.jpg',
  mind: '/targets/koon-seng.mind',
  width: 2 * HOUSE_W, // 11.2 m across
  top: GROUND_H + UPPER_H + CORNICE_H, // y of the image's top edge (7.95)
  bottom: GROUND_H - 0.15, // y of the image's bottom edge (3.25)
  pixels: [1120, 470],
};
TARGET.height = TARGET.top - TARGET.bottom; // 4.7 m
TARGET.centerY = (TARGET.top + TARGET.bottom) / 2; // 5.6

export const EYE_H = 1.6;

// The printed Lens card (#/print): the photo comes out about 26 cm wide on A4.
// Trackers without metric scale (MindAR) assume this size.
export const PRINT_W = 0.26;

// Where the Heritage Lens puts the viewer in the life-size street (street x, z):
// in the road a step off the far kerb, facing the Koon Seng row. That is clear
// of every traffic and walking lane (cars at z 7.0, 8.2 and 9.4 are at most
// about 1 m wide either side; people walk at 11.6 and 12.1), so nobody walks or
// drives through the camera, and 10.75 m back the 8 m facade still fits a
// portrait phone's view (about 63 degrees top to bottom). x = -2.8 faces the
// left card house and keeps 2.8 m from the far pavement's lamp posts (x 0 and
// -11.2) and trees (5.6, -16.8), which stand 0.4 m behind the viewer.
export const LENS_VIEW = { x: -2.8, z: FAR_KERB_Z - 0.25 };
// With world tracking and a card or facade on a wall, the viewer keeps their
// real distance from it, within these (street z): off the near kerb, so not in
// a front yard, and short of the far pavement, so not inside the far row.
export const MIN_VIEW_Z = KERB_Z + 0.4;
export const MAX_VIEW_Z = FAR_KERB_Z;
