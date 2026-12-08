# house-designer Specification

## Purpose
TBD - created by archiving change add-house-and-character-sandbox. Update Purpose after archive.
## Requirements
### Requirement: The house is a cutaway of four rooms on two floors

Each world SHALL contain exactly four rooms, arranged two per floor in a 2x2
cutaway seen from the side, with all four visible at once. Each room holds its
own furniture and its own wall and floor colour, and editing one MUST NOT
disturb any other.

#### Scenario: Seeing the whole house

- **WHEN** Rotem opens a world
- **THEN** all four rooms are shown at once, two upstairs and two downstairs
- **AND** the furniture she placed in each is visible in place

#### Scenario: Editing one room leaves the others alone

- **WHEN** Rotem rearranges the bedroom
- **THEN** the other three rooms keep everything she placed in them

### Requirement: Tapping a room zooms in to design it

Tapping a room in the house view SHALL zoom that room to fill the screen for
designing, and a control MUST return to the whole-house view. Zooming exists so
that touch targets stay large enough for a child's finger; a quarter-screen
room is too small to arrange furniture in directly.

#### Scenario: Zooming into a room

- **WHEN** Rotem taps the kitchen in the house view
- **THEN** the kitchen fills the screen with its furniture drawer available

#### Scenario: Returning to the house

- **WHEN** Rotem taps the back control while zoomed into a room
- **THEN** the whole house is shown again with her changes in place

### Requirement: Furniture is placed by dragging from a drawer

The designer SHALL present a drawer of available items grouped by category.
Dragging an item from the drawer into the room MUST place a copy of it at the
position where the finger was released.

#### Scenario: Dragging a sofa into the room

- **WHEN** Rotem presses an item in the drawer and drags it into the room
- **THEN** a copy of that item appears in the room at the release point
- **AND** the drawer still offers the same item, so it can be placed again

#### Scenario: Released back over the drawer

- **WHEN** Rotem drags an item out and releases it while still over the drawer
- **THEN** no item is placed and nothing changes

### Requirement: Placed furniture can be rearranged

Tapping a placed item SHALL select it and reveal controls to resize, flip,
raise or lower its layer, and delete it. Dragging a placed item MUST move it.
Item scale MUST be clamped to a usable range so an item can never be shrunk or
enlarged past the point of being grabbable again.

#### Scenario: Moving an item

- **WHEN** Rotem drags a placed chair
- **THEN** the chair follows her finger and stays where she releases it

#### Scenario: Deleting an item

- **WHEN** Rotem selects an item and taps delete
- **THEN** the item is removed from the room
- **AND** no other item is affected

#### Scenario: Resizing to the limit

- **WHEN** Rotem repeatedly taps the shrink control on a selected item
- **THEN** the item stops shrinking at the minimum size and remains selectable

### Requirement: Items are drawn in depth order

Furniture SHALL be drawn back to front by the baseline it stands on, so an item
nearer the front of the room overlaps one further back. Wall-mounted items MUST
draw behind everything standing on the floor.

#### Scenario: Chair in front of a table

- **WHEN** a chair is placed with a lower baseline than a table
- **THEN** the chair is drawn in front of the table

#### Scenario: Picture behind a wardrobe

- **WHEN** a wall picture and a floor-standing wardrobe overlap
- **THEN** the wardrobe is drawn in front of the picture

### Requirement: Tapping picks the frontmost item
A tap MUST select the frontmost thing under it, so what looks on top is what is
picked — except that a person beats furniture. A character standing at something
she can use is covered by it, and the controls that appear on her would be
unreachable exactly when they are wanted.

#### Scenario: Overlapping furniture
- **WHEN** two items overlap and the overlap is tapped
- **THEN** the one drawn in front is selected

#### Scenario: A character standing at furniture
- **WHEN** a character stands within an item and the two overlap under a tap
- **THEN** the character is selected
- **AND** the item can still be selected by tapping it beside her

### Requirement: Wall and floor colour are changeable per room

Each room SHALL offer a palette for wall colour and a palette for floor colour.
A chosen colour MUST apply only to the current room and MUST persist with the
world.

#### Scenario: Repainting one room

- **WHEN** Rotem picks a new wall colour in the bedroom
- **THEN** only the bedroom wall changes
- **AND** the colour is still there when she reopens the world

### Requirement: Play cannot fail

The designer SHALL present no score, no timer, no objective and no failure
state, and MUST NOT block any arrangement of items as invalid.

#### Scenario: An unusual arrangement

- **WHEN** Rotem puts a bathtub in the kitchen and stacks a lamp on a bed
- **THEN** the game allows it without warning, correction or penalty

### Requirement: Floors have a pattern as well as a colour
A room's floor MUST carry a pattern — boards, tiles and so on — chosen
separately from its colour, and both MUST be remembered per room.

#### Scenario: Choosing a floor pattern
- **WHEN** a floor pattern is chosen in a room
- **THEN** that room's floor is drawn in it
- **AND** the other three rooms are unchanged

#### Scenario: A room saved before patterns existed
- **WHEN** a world saved without a floor pattern is loaded
- **THEN** its floors are the original boards

### Requirement: Anything on or in something draws in front of it
Anything resting on, sitting in, or held by another object MUST be drawn in
front of that object, whatever its own position would otherwise imply. This
cannot be left to the ordinary rule, because things placed on top of something
sit higher up the screen and so sort *behind* it.

This has been rediscovered three times — a character standing at furniture, a
cat on a sofa, food in a fridge — and it will be found again by the next
feature that puts one object on another.

#### Scenario: Somebody sitting on a sofa
- **WHEN** a character sits on a sofa
- **THEN** she is drawn in front of it, not behind its back

#### Scenario: A cat on a sofa
- **WHEN** a cat settles on the cushions
- **THEN** it is drawn in front of the sofa

#### Scenario: Something in a container
- **WHEN** food is inside an open fridge
- **THEN** it is drawn in the doorway rather than behind the door

#### Scenario: A container that moves
- **WHEN** a container is dragged across the room
- **THEN** whatever is inside it goes too, rather than staying where the
  container used to be

### Requirement: Placed items can cycle through their colour variants
Any placed item whose catalog entry declares more than one colour SHALL offer a
1-tap colour cycle control alongside its arrange controls (separated from play
controls by a visual gap), allowing every furniture tint and all eight
whiteboard marker colours to be reached.

#### Scenario: Cycling a marker's colour
- **WHEN** Rotem selects a placed marker and repeatedly taps the colour control
- **THEN** it cycles through all eight declared colours and wraps back to the first

#### Scenario: A single-colour item
- **WHEN** Rotem selects an item with only one declared colour
- **THEN** no colour cycle control is shown

### Requirement: Walls have a pattern as well as a colour
A room's wall SHALL carry a cut-paper pattern (`plain`, `stripes`, `dots`,
`stars`, `wainscot`, `brick`) chosen separately from its colour in Row 2 of the
Wall Paint drawer, gated by stroke legibility at cutaway scale and persisted per
room.

#### Scenario: Choosing a wallpaper pattern
- **WHEN** Rotem taps a wallpaper pattern chip in a room
- **THEN** that room's wall is drawn in that pattern while other rooms are unchanged
- **AND** the pattern survives save and reload

### Requirement: The drawer pages cleanly when a tab holds more than ten entries
When a drawer tab contains more than ten items or people, the drawer SHALL
paginate at nine tiles per page with touch-sized `◀` / `▶` controls (clear of
the drawer close button) and horizontal swipe support.

#### Scenario: A busy People or Decor drawer
- **WHEN** a tab holds more than ten entries
- **THEN** paging arrows appear inside the panel without colliding with the close button
- **AND** tapping `▶` reveals the remaining entries

### Requirement: The cutaway exterior matches the street exterior
The cutaway house's roof and carcass colours SHALL reflect the building's
configured `front` design from the Exterior Designer.

#### Scenario: Painting a building on the street
- **WHEN** Rotem paints a building's exterior walls and roof on the street and opens it
- **THEN** the cutaway shell uses those chosen colours



### Requirement: Framed draw-your-own wall art, Mini Shop kit, and surprise Mailbox gifts
Selecting a placed `picture` or `poster` SHALL offer a `draw` Play pip opening the drawing canvas with a built-in full 8-color paintbox (`palette: [0..7]`) requiring zero classroom markers, rendering strokes clipped inside the frame/poster in Room and Cutaway. The `store` tab SHALL include `cash_register` (switch action `ring` with ding sound and pop-out coin drawer) and holdable `shopping_bag`. Locked Mailbox gifts (`fairy_lights`, `disco_ball`, `unicorn_plush`, `birthday_banner`) SHALL stay hidden from the `decor` drawer until unlocked, display a pulsing golden ✨ sparkle breadcrumb from the `+` button through `Decor` and `▶` to the tile until placed, and `disco_ball` (`party` switch) SHALL animate colored beams and room Dance Party cheering.
