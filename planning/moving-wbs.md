# Moving out: work breakdown structure

- **Owner:** Murchid
- **Exercise:** `area-bootstrap.pdf`, "Thirty tasks to move out"

> You are moving out of your studio in three weeks. Hand over the keys on the
> wrong day and you pay another month of rent.

## Assumptions

- The new flat is already rented; only the move out is planned here.
- The calendar runs from day 1 (D1) to the key handover on **D21**, fixed.
- Durations are **working time**, half a day (4 h) at most per task.
- People: **Me**, **Friend A** (has a car), **Friend B**, the **Landlord**.

## Tasks

| # | Task | Duration | Predecessors | Who | Day |
| - | ---- | -------- | ------------ | --- | --- |
| 1 | Give notice to the landlord by registered letter | 1 h | — | Me | D1 |
| 2 | Agree on the inspection and key handover date | 0.5 h | 1 | Me, Landlord | D2 |
| 3 | Confirm the move-in date at the new flat | 0.5 h | — | Me | D1 |
| 4 | Compare van rental offers | 2 h | 3 | Me | D2 |
| 5 | Book the van for moving day | 0.5 h | 2, 4 | Me | D3 |
| 6 | Ask two friends to help on moving day | 0.5 h | 2 | Me | D3 |
| 7 | Collect boxes from shops | 2 h | — | Friend A | D4 |
| 8 | Buy tape, markers and bubble wrap | 1 h | — | Me | D4 |
| 9 | Sort belongings: keep, give away, throw away | 4 h | — | Me | D5 |
| 10 | Sell or give away unwanted furniture | 3 h | 9 | Me | D6–D10 |
| 11 | Take discarded items to the recycling centre | 2 h | 9 | Friend A | D18 → **D12** |
| 12 | Pack books and seasonal clothes | 3 h | 7, 8, 9 | Me | D8 |
| 13 | Pack the kitchen, keeping a survival box | 3 h | 12 | Me | D12 |
| 14 | Pack everything else except daily essentials | 4 h | 13 | Me | D16 |
| 15 | Dismantle the furniture | 2 h | 10, 14 | Me, Friend A | D18 |
| 16 | Set up mail forwarding | 0.5 h | 3 | Me | D5 |
| 17 | Transfer the internet contract | 1 h | 3 | Me | D5 |
| 18 | Transfer electricity and water contracts | 1 h | 3 | Me | D6 |
| 19 | Update the address with bank, school and insurance | 1 h | 3 | Me | D6 |
| 20 | Pick up the van | 1 h | 5, 15 | Me | D19 |
| 21 | Load the van | 3 h | 6, 20 | Me, Friend A, Friend B | D19 |
| 22 | Drive to the new flat and unload | 3 h | 21 | Me, Friend A, Friend B | D19 |
| 23 | Return the van | 1 h | 22 | Me → **Friend A** | D19 |
| 24 | Deep clean the empty studio | 4 h | 22 | Me | D20 |
| 25 | Repair small damage (wall holes, paint) | 3 h | 22 | Friend B | D20 |
| 26 | Take meter readings and photos of every room | 0.5 h | 24, 25 | Me | D21 |
| 27 | Final inspection with the landlord | 1 h | 2, 26 | Me, Landlord | D21 |
| 28 | Sign the inspection report | 0.5 h | 27 | Me, Landlord | D21 |
| 29 | **Hand over the keys** | 0.5 h | 28 | Me | **D21** |
| 30 | Send the new address for the deposit refund | 0.5 h | 28 | Me | D21 |
| 31 | Follow up on the deposit refund | 0.5 h | 30 | Me | D21 + 1 month |

## Critical path

The longest chain of dependent work that ends at the key handover:

```
9 Sort (4h) -> 12 Pack books (3h) -> 13 Pack kitchen (3h) -> 14 Pack the rest (4h)
-> 15 Dismantle (2h) -> 20 Pick up van (1h) -> 21 Load (3h) -> 22 Unload (3h)
-> 24 Clean (4h) -> 26 Readings (0.5h) -> 27 Inspection (1h) -> 28 Report (0.5h)
-> 29 Keys (0.5h)                                              TOTAL: 29.5 h
```

Every other chain is shorter. For example, the paperwork chain
3 → 17 → nothing totals 1.5 h, and the van chain 3 → 4 → 5 → 20 totals 4 h
before it joins the critical path.

## The three questions

**Which task can slip by two days without moving the key handover date?**
Task 17, *transfer the internet contract*. Nothing depends on it, and it is
done on D5 with two weeks of float before moving day.

**Which task moves everything the moment it slips by one hour?**
Task 21, *load the van*. It sits on the critical path with no float, and its
whole day is fixed by outside commitments: the van is rented for a time slot
and the two friends are only free that day. One hour late on loading means
unloading late, returning the van late (extra fee) and starting the cleaning
on a shorter day.

**Where do two tasks fight over the same person on the same day?**
- **Friend A on D18**: task 11 (recycling run, needs the car) and task 15
  (dismantling) were both planned that day. Task 11 has float, so it moves to
  **D12**.
- **Me on D19 evening**: task 23 (return the van) and the end of unloading
  compete. Task 23 is reassigned to **Friend A**, who can drive it back while
  I finish placing boxes in the new flat.

## What we forgot on the first pass

Task 26, *meter readings and photos*. Without them, the landlord's inspection
is our word against theirs, and that is how a deposit is lost. Task 25,
*repairs*, was also missing: cleaning alone does not fix wall holes.
