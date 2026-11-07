"use client";
import { AddToCalendar } from "../add-to-calendar";
import { AttendanceVerification } from "../attendance-verification";
import { EventPhoto } from "../event-photo";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { accountLinks, parseProfileTab } from "@/lib/profile-navigation";
import { useDemo } from "./provider";
import {
  demoLeaders,
  demoOrganizer,
  demoPeople,
  demoSpots,
  demoStats,
} from "@/lib/demo/model";
import { eventActions } from "@/lib/event-actions";
import { Category, EventCard, Icon, Stats } from "../ui";
import { Explore } from "../explore";
import type { Event } from "@/lib/data";
const eventHref = (e: Event) => `/demo/events/${e.id}`;
export function DemoApp({ screen }: { screen: string[] }) {
  const { state, act, reset, message, error, storageNotice } = useDemo();
  const path = usePathname();
  const query = useSearchParams().get("q") ?? "";
  const [confirmReset, setConfirmReset] = useState(false);
  const person = demoPeople.find((p) => p.id === state.participantId)!;
  const links = [
    ["/demo", "Explore", "map"],
    ["/demo/leaderboard", "Leaderboard", "trophy"],
    ["/demo/profile", "Profile", "user"],
  ];
  const nav = links.map(([href, label, icon]) => (
    <Link
      key={href}
      href={href}
      aria-current={path === href ? "page" : undefined}
      className={
        (
          href === "/demo"
            ? path === href || path.startsWith("/demo/events/")
            : path === href
        )
          ? "active"
          : ""
      }
    >
      <Icon name={icon} />
      <span>{label}</span>
    </Link>
  ));
  return (
    <div className="demo-root">
      <header className="topbar">
        <div className="nav-inner">
          <Link className="brand" href="/demo">
            Community<strong>Hub</strong>
          </Link>
          <nav className="desktop-nav" aria-label="Demo navigation">
            {nav}
          </nav>
          <div className="row">
          <span className="tag demo-label">Demo Mode</span>
          <details className="account-control demo-account">
            <summary className="account-trigger" aria-label="Demo profile menu"><Icon name="user" /></summary>
            <nav className="account-menu" aria-label="Demo profile menu">
              <div className="account-menu-heading"><strong>Demo profile</strong><span>Fictional activity only</span></div>
              {accountLinks("admin", true).map(item => <Link key={item.href} href={item.href}><Icon name={item.icon} />{item.label}</Link>)}
            </nav>
          </details>
          </div>
        </div>
      </header>
      <div className="demo-toolbar">
        <div className="row between wrap">
          <span className="small">Sample data only · No real registrations, hours or points.</span>
          <Link className="btn outline" href="/">Exit Demo Mode</Link>
        </div>
        <details className="demo-presenter-controls">
          <summary>Demo Controls</summary>
        <div className="demo-controls">
          <label>
            Perspective
            <select
              aria-label="Demo perspective"
              value={state.perspective}
              onChange={(e) =>
                act({
                  type: "perspective",
                  perspective: e.target.value as "participant" | "organizer",
                })
              }
            >
              <option value="participant">Participant</option>
              <option value="organizer">Organizer</option>
            </select>
          </label>
          {state.perspective === "participant" ? (
            <label>
              Fictional participant
              <select
                aria-label="Fictional participant"
                value={person.id}
                onChange={(e) =>
                  act({ type: "participant", userId: e.target.value })
                }
              >
                {demoPeople
                  .filter((p) => p.id !== demoOrganizer)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <p className="small">Jordan Ellis · Demo organizer</p>
          )}
          <Link className="btn outline" href="/demo/organizer">
            Organizer tools
          </Link>
          <button className="btn ghost" onClick={() => setConfirmReset(true)}>
            Reset Demo
          </button>
        </div>
        <p className="small muted">
          Simulated activity only ·{" "}
          {new Date(state.now).toLocaleString("en-US", {
            timeZone: "America/Los_Angeles",
            dateStyle: "medium",
            timeStyle: "short",
          })}{" "}
          Pacific · No real registrations, hours or points.
        </p>
        {confirmReset && (
          <div
            className="soft-note"
            role="region"
            aria-label="Reset demo confirmation"
          >
            <p>
              Restore the original demo? Only this tab’s simulated activity will
              be reset.
            </p>
            <div className="row wrap">
              <button
                className="btn"
                onClick={() => {
                  window.history.replaceState(
                    null,
                    "",
                    window.location.pathname,
                  );
                  reset();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset
              </button>
              <button
                className="btn outline"
                onClick={() => setConfirmReset(false)}
              >
                Keep Demo
              </button>
            </div>
          </div>
        )}
        </details>
        {storageNotice && (
          <p className="small muted" role="status">
            {storageNotice}
          </p>
        )}
        {error && (
          <p className="error-note" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="demo-message small" role="status">
            {message}
          </p>
        )}
      </div>
      <div className="shell">
        {screen.length === 0 ? (
          <>
            <div className="demo-intro">
              <b>A little time. A stronger neighborhood.</b>
              <p className="muted small">
                Discover fictional activities across Los Angeles. Photos are
                representative stock imagery; venues are not affiliated with
                this demo.
              </p>
            </div>
            <Explore
              key={state.anchor}
              initialQuery={query}
              events={state.events.filter(
                (e) => Date.parse(e.endsAt) > Date.parse(state.now),
              )}
              error=""
              basePath="/demo"
              now={state.now}
              optInMap
            />
          </>
        ) : screen[0] === "events" ? (
          <DemoEvent id={screen[1]} />
        ) : screen[0] === "profile" ? (
          <DemoProfile key={state.anchor} />
        ) : screen[0] === "leaderboard" ? (
          <DemoLeaderboard />
        ) : (
          <DemoOrganizer key={state.anchor} />
        )}
      </div>
      <nav className="mobile-nav" aria-label="Demo mobile navigation">
        {nav}
      </nav>
    </div>
  );
}
function DemoEvent({ id }: { id: string }) {
  const { state, act } = useDemo();
  const event = state.events.find((e) => e.id === id);
  if (!event)
    return (
      <div className="page">
        <h1>Demo event not found</h1>
        <Link href="/demo">Back to demo Explore</Link>
      </div>
    );
  const registration = state.registrations.find(
    (r) => r.eventId === id && r.userId === state.participantId,
  );
  const spots = demoSpots(state, id);
  const actions = eventActions(
    event,
    registration?.status ?? null,
    spots,
    new Date(state.now),
  );
  const saved = state.saved.some(
    (s) => s.eventId === id && s.userId === state.participantId,
  );
  const attended = state.attendance.some(
    (a) => a.eventId === id && a.userId === state.participantId,
  );
  return (
    <div className="page">
      <Link className="backlink" href="/demo">
        ← Back to demo Explore
      </Link>
      <div className="cols-main">
        <div className="stack">
          <section className="card card-pad">
            <div className="event-hero">
              <EventPhoto event={event} />
              <div>
                <Category event={event} />
                <h1>{event.title}</h1>
                <div className="event-meta">
                  <p>
                    <Icon name="calendar" /> {event.date}
                  </p>
                  <p>
                    <Icon name="clock" /> {event.time}
                  </p>
                  <p>
                    <Icon name="pin" /> {event.place}
                  </p>
                </div>
                {state.perspective === "participant" ? (
                  <>
                    <div className="row wrap">
                      {actions.register && (
                        <button
                          className="btn"
                          onClick={() => act({ type: "register", eventId: id })}
                        >
                          {registration?.status === "cancelled"
                            ? "Register Again"
                            : "Sign Up"}
                        </button>
                      )}
                      {actions.cancel && (
                        <button
                          className="btn outline"
                          onClick={() => act({ type: "cancel", eventId: id })}
                        >
                          Cancel Registration
                        </button>
                      )}
                      {actions.save && (
                        <button
                          className="btn ghost"
                          onClick={() => act({ type: "save", eventId: id })}
                        >
                          <Icon name="bookmark" />{" "}
                          {saved ? "Saved — Remove" : "Save"}
                        </button>
                      )}
                    </div>
                    {registration?.status === "cancelled" && (
                      <p className="small muted" role="status">
                        Your demo registration is cancelled.
                      </p>
                    )}
                    {registration?.status === "registered" && !actions.ended && <AddToCalendar event={event} demo />}
                    {!actions.open && (
                      <p className="soft-note">
                        {actions.ended
                          ? "This demo event has ended."
                          : "Registration is closed."}{" "}
                        {attended
                          ? "Your simulated attendance has been verified."
                          : ""}
                      </p>
                    )}
                    {actions.open && spots === 0 && !registration && (
                      <p className="muted">This demo event is full.</p>
                    )}
                  </>
                ) : (
                  <p className="soft-note">
                    Organizer perspective.{" "}
                    <Link href="/demo/organizer">Manage attendance</Link>, or
                    switch to Participant to register.
                  </p>
                )}
              </div>
            </div>
            <div className="demo-facts">
              <div>
                <b>{spots}</b>
                <span>Spots available</span>
              </div>
              <div>
                <b>
                  {(Date.parse(event.endsAt) - Date.parse(event.startsAt)) /
                    3600000}{" "}
                  hours
                </b>
                <span>Event duration</span>
              </div>
              <div>
                <b>{event.points} points</b>
                <span>After simulated verification</span>
              </div>
            </div>
          </section>
          <section className="card card-pad">
            <h2>About this activity</h2>
            <p className="about">{event.description}</p>
            <p className="soft-note small">
              Demonstration only. This is not a scheduled public event.
              Organizer names and participants are fictional. Do not attend
              based on this listing.
            </p>
            <h3>What to expect</h3>
            <p className="muted about">
              A welcoming group, simple tasks, and a chance to connect with
              neighbors. Participation is simulated here; only organizer
              verification adds demo points.
            </p>
          </section>
        </div>
        <aside className="stack">
          <section className="card card-pad">
            <h3>Event Location</h3>
            <p className="about">
              <b>{event.place}</b>
              <br />
              {event.address}
            </p>
            <Link className="backlink" href="/demo">
              View locations on demo map
            </Link>
            <p className="small muted about">
              Approximate public gathering point, manually selected. No
              geocoding.
            </p>
          </section>
          <section className="card card-pad">
            <h3>Organizer</h3>
            <p className="about">
              <b>{event.organizer}</b>
              <br />
              <span className="small muted">
                Fictional community group · managed by Jordan Ellis in this demo
              </span>
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
function DemoProfile() {
  const { state, act } = useDemo();
  const requestedTab = parseProfileTab(useSearchParams().get("tab"));
  const [tab, setTab] = useState<string>(requestedTab);
  useEffect(() => setTab(requestedTab), [requestedTab]);
  const person = demoPeople.find((p) => p.id === state.participantId)!;
  const attendance = state.attendance.filter((a) => a.userId === person.id);
  const registered = state.registrations.filter(
    (r) => r.userId === person.id && r.status === "registered",
  );
  const upcoming = state.events.filter(
    (e) =>
      Date.parse(e.endsAt) > Date.parse(state.now) &&
      registered.some((r) => r.eventId === e.id),
  );
  const past = state.events.filter(
    (e) =>
      Date.parse(e.endsAt) <= Date.parse(state.now) &&
      registered.some((r) => r.eventId === e.id),
  );
  const saved = state.events.filter((e) =>
    state.saved.some((s) => s.eventId === e.id && s.userId === person.id),
  );
  const list =
    tab === "Saved" ? saved : tab === "Past Activity" ? past : upcoming;
  return (
    <div className="page">
      <section className="card card-pad">
        <div className="row wrap">
          <span className="avatar">
            {person.name
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </span>
          <div>
            <h1>{person.name}</h1>
            <p className="muted small">Fictional demo participant</p>
          </div>
        </div>
        <p className="about">{person.bio}</p>
        <Stats values={demoStats(state, person.id)} />
        <p className="small muted">
          Simulated community impact. These totals never appear on the real
          leaderboard.
        </p>
      </section>
      <div className="tabs">
        {["Overview", "Upcoming", "Past Activity", "Saved"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <section className="card card-pad">
        <h2>{tab === "Overview" ? "My Upcoming Events" : tab}</h2>
        {tab === "Overview" && (
          <p className="muted about">
            Interests: {person.interests.join(" · ")}
          </p>
        )}
        {list.length ? (
          list.map((e) => (
            <div key={e.id}>
              <EventCard event={e} href={eventHref(e)} />
              {(tab === "Upcoming" || tab === "Overview") && <AddToCalendar event={e} demo />}
              {tab === "Past Activity" && (
                <p className="small muted">
                  {attendance.some((a) => a.eventId === e.id)
                    ? "Simulated attendance verified"
                    : "Awaiting demo organizer verification"}
                </p>
              )}
              {tab === "Saved" && (
                <button
                  className="btn ghost"
                  disabled={
                    state.perspective !== "participant" ||
                    Date.parse(e.endsAt) <= Date.parse(state.now)
                  }
                  onClick={() => act({ type: "save", eventId: e.id })}
                >
                  Remove from Saved
                </button>
              )}
            </div>
          ))
        ) : (
          <p className="empty">
            {tab === "Saved"
              ? "No saved demo activities yet. Use Save on a demo event’s details to keep it here."
              : tab === "Past Activity" ? "No past demo registrations yet. Registered activities appear here after they end on the demo clock; points require simulated organizer verification." : "No upcoming demo registrations yet. Sign up for an activity to see it here."}{" "}
            <Link href="/demo">Explore activities</Link>
          </p>
        )}
      </section>
    </div>
  );
}
function DemoLeaderboard() {
  const { state } = useDemo();
  const leaders = demoLeaders(state);
  const rank = leaders.findIndex((p) => p.id === state.participantId) + 1;
  return (
    <div className="page">
      <div className="heading-row">
        <h1>Community Leaderboard</h1>
        <p className="muted">
          Fictional neighbors, real examples of how verified participation adds
          up.
        </p>
      </div>
      <div className="cols-main">
        <section className="card card-pad">
          <h2>Demo rankings · All time</h2>
          <div className="demo-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Participant</th>
                  <th>Points</th>
                  <th>Events</th>
                  <th>Volunteer hours</th>
                </tr>
              </thead>
              <tbody>
                {leaders.map((p, i) => (
                  <tr
                    key={p.id}
                    className={
                      p.id === state.participantId ? "demo-current" : ""
                    }
                  >
                    <td>{i + 1}</td>
                    <th scope="row">
                      {p.name}
                      {p.id === state.participantId ? " (you)" : ""}
                    </th>
                    <td>{p.points}</td>
                    <td>{p.events}</td>
                    <td>{p.hours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside className="stack">
          <section className="card card-pad">
            <h3>Your demo standing</h3>
            <p className="about">
              {rank
                ? `#${rank} among verified demo participants`
                : "No verified demo participation yet"}
            </p>
            <Stats values={demoStats(state, state.participantId)} />
          </section>
          <section className="soft-note">
            <b>Participation, then recognition</b>
            <p className="small about">
              Volunteering earns 50 points; community events earn 10. Only
              verified attendance creates a demo point transaction. Volunteer
              hours come from verified minutes.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
function DemoOrganizer() {
  const { state, act } = useDemo();
  const [selected, setSelected] = useState("demo-event-1");
  const event = state.events.find((e) => e.id === selected)!;
  const registrations = state.registrations.filter(
    (r) => r.eventId === selected && r.status === "registered",
  );
  const ended = Date.parse(event.endsAt) <= Date.parse(state.now);
  const duration = Math.floor(
    (Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60000,
  );
  return (
    <div className="page">
      <div className="heading-row">
        <h1>Demo Organizer</h1>
        <p className="muted">Jordan Ellis · Fictional community coordinator</p>
      </div>
      <details className="soft-note demo-guide">
        <summary>Presentation walkthrough</summary>
        <ol>
          <li>
            In Participant perspective, register Maya for Echo Park Lakeside
            Cleanup.
          </li>
          <li>
            Open Profile to see the registration; try cancellation and Register
            Again.
          </li>
          <li>
            Switch to Organizer, return here, and advance demo time past the
            cleanup.
          </li>
          <li>
            Verify Maya’s attendance. Open Profile and Leaderboard to see the
            updated hours and points.
          </li>
          <li>Use Reset Demo before the next presentation.</li>
        </ol>
      </details>
      <section className="card card-pad">
        <label className="field-label" htmlFor="demo-managed-event">
          Manage a demo activity
        </label>
        <select
          id="demo-managed-event"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          {state.events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
              {e.id.includes("history") ? " — historical" : ""}
            </option>
          ))}
        </select>
        <div className="demo-facts">
          <div>
            <b>{registrations.length}</b>
            <span>Registrations</span>
          </div>
          <div>
            <b>{event.capacity}</b>
            <span>Capacity</span>
          </div>
          <div>
            <b>
              {state.attendance.filter((a) => a.eventId === selected).length}
            </b>
            <span>Verified</span>
          </div>
        </div>
        <EventCard event={event} href={eventHref(event)} />
        {state.perspective !== "organizer" ? (
          <div className="soft-note">
            <p>Switch to the fictional organizer to manage attendance.</p>
            <button
              className="btn"
              onClick={() =>
                act({ type: "perspective", perspective: "organizer" })
              }
            >
              Switch to Organizer
            </button>
          </div>
        ) : !ended ? (
          <div className="soft-note">
            <p>
              Attendance is verified only after the event ends. Advance the demo
              clock to demonstrate this safely.
            </p>
            <button
              className="btn"
              onClick={() => act({ type: "advance", eventId: selected })}
            >
              Advance Demo Time Past This Event
            </button>
            <p className="small muted">
              Changes the simulated clock only. Earlier activities close for
              registration until Reset Demo.
            </p>
          </div>
        ) : (
          <p className="soft-note">
            This simulated event has ended. Verify registered participants
            below.
          </p>
        )}
        <h2 className="about">Participants</h2>
        {registrations.length ? (
          registrations.map((r) => {
            const person = demoPeople.find((p) => p.id === r.userId)!;
            const verified = state.attendance.find(
              (a) => a.eventId === selected && a.userId === r.userId,
            );
            return (
              <div className="manage-row demo-attendee" key={`${selected}-${r.userId}`}>

                <div>
                  <h3>{person.name}</h3>
                  <p className="small muted">
                    Fictional participant
                    {verified
                      ? ` · Verified · ${event.points} points · ${verified.minutes} volunteer minutes`
                      : " · Registered"}
                  </p>
                </div>
                {verified ? (
                  <span className="tag">
                    <Icon name="check" /> Verified
                  </span>
                ) : (
                  <AttendanceVerification name={person.name} volunteer={event.type === "volunteer"} maximum={duration} points={event.points}
                    disabled={!ended || state.perspective !== "organizer"}
                    onConfirm={minutes => { act({type:"verify", eventId:selected, userId:r.userId, minutes}); return true; }} />
                )}
              </div>
            );
          })
        ) : (
          <p className="empty">
            No demo registrations yet. Switch to Participant and sign up first.
          </p>
        )}
      </section>
    </div>
  );
}
