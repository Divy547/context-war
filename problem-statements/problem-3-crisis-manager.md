# Problem 3: The Crisis Manager

> Source: https://www.klymb.ai/hackathons/klymb-vibe-code (captured 19 Dec 2026, 21:48 IST). Original wording; only Markdown formatting added.

**Two venues close. How much of the festival can you save?**

Build a planner for a fictional college festival with 5,000 attendees, 50 volunteers, 10 venues, 30 events and INR 5 lakh remaining. Keep the festival running as conditions change.

## What to build

1. Read the timetable, venue capacities, volunteer shifts, event priorities, available budget and operating costs. Produce a feasible starting plan.
2. Process updates in order. A speaker cancels, two venues close and a sponsor withdraws. Revise upcoming events while keeping completed ones fixed.
3. Respect venue capacities, minimum staffing, time conflicts and the revised budget. Count an event only if all its requirements are met.
4. Explain which events moved or were cancelled and why. Show total spending, unassigned volunteers and the impact of each update.

## Demo case

**The budget drops by 30% to INR 3.5 lakh. A workshop for 200 loses its room. The available replacements seat 120 and 220 people.**

Use the 220-seat venue if it is affordable, available and staffed. Otherwise move the event to a feasible slot or cancel it. The smaller room alone cannot serve 200 people.

## Required output

Return a revised schedule after each update with event IDs, slots, rooms, staffing, status and costs. Include total spend, remaining funds and a change log with reasons.

## Case score · 100 points

- 30 points for completed events
- 20 for budget efficiency
- 20 for resource allocation
- 20 for adapting to disruptions
- 10 for consistency between the schedule, costs and change log

Infeasible assignments earn no completion credit.
