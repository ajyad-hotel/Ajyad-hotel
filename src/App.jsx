
import React, { useEffect, useMemo, useState } from "react";
import { db } from "./supabase";

const cash = n =>
  new Intl.NumberFormat("ar-EG").format(Number(n || 0)) + " ج.م";

const toIsoLocal = (date, time) => new Date(`${date}T${time || "12:00"}`).toISOString();

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const initialForm = {
  full_name: "",
  phone: "",
  identity_number: "",
  check_in: today(),
  check_out: "",
  check_in_time: "14:00",
  check_out_time: "12:00",
  adults: 1,
  notes: "",
};

const styles = {
  page: { minHeight: "100vh", background: "#f4f5f8", color: "#202b40", direction: "rtl", fontFamily: "Arial,sans-serif" },
  header: { background: "#14243e", color: "white", padding: "18px 5%", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 },
  nav: { display: "flex", gap: 8, padding: "14px 5%", background: "white", flexWrap: "wrap", borderBottom: "1px solid #ddd" },
  main: { padding: "22px 5%", maxWidth: 1400, margin: "auto" },
  card: { background: "white", padding: 16, borderRadius: 12, boxShadow: "0 2px 8px #0000000b", border: "1px solid #e7e9ef" },
  button: { background: "#172b4d", color: "white", border: 0, borderRadius: 8, padding: "10px 16px", cursor: "pointer" },
  input: { width: "100%", boxSizing: "border-box", padding: 11, border: "1px solid #ccd2dc", borderRadius: 8, marginTop: 6, marginBottom: 12, fontSize: 15 },
  muted: { color: "#778196", fontSize: 13 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(145px,1fr))", gap: 12 },
};

function Btn({ children, onClick, secondary = false }) {
  return <button onClick={onClick} style={{ ...styles.button, background: secondary ? "#e9edf4" : "#172b4d", color: secondary ? "#172b4d" : "white" }}>{children}</button>;
}

function Field({ label, ...props }) {
  return <label style={{ display: "block", marginBottom: 4 }}>{label}<input {...props} style={styles.input} /></label>;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [balances, setBalances] = useState([]);
  const [guests, setGuests] = useState([]);
  const [reservationGuests, setReservationGuests] = useState([]);
  const [companions, setCompanions] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [roomOps, setRoomOps] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupLinks, setGroupLinks] = useState([]);
  const [groupPayments, setGroupPayments] = useState([]);
  const [roomMoves, setRoomMoves] = useState([]);
  const [changeLogs, setChangeLogs] = useState([]);
  const [groupRoomRates, setGroupRoomRates] = useState({});
  const [groupSearch, setGroupSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [selectedGroupReservations, setSelectedGroupReservations] = useState([]);
  const [groupForm, setGroupForm] = useState({ group_name: "", contact_name: "", contact_phone: "", pricing_mode: "per_room", person_nightly_rate: "", notes: "" });
  const [groupPayment, setGroupPayment] = useState({ amount: "", method: "cash", reference: "", notes: "" });
  const [groupStayForm, setGroupStayForm] = useState({ check_in: today(), check_out: "", check_in_time: "14:00", check_out_time: "12:00" });
  const [selectedGroupRoomIds, setSelectedGroupRoomIds] = useState([]);
  const [groupOccupants, setGroupOccupants] = useState({});
  const [bookingKind, setBookingKind] = useState("confirmed");
  const [holdHours, setHoldHours] = useState("2");
  const [tab, setTab] = useState("home");
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [selectedGuest, setSelectedGuest] = useState(null);
  const [guestSearch, setGuestSearch] = useState("");
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingDateFilter, setBookingDateFilter] = useState("all");
  const [customBookingDate, setCustomBookingDate] = useState(today());
  const [availabilityType, setAvailabilityType] = useState("الكل");
  const [showTonightOnly, setShowTonightOnly] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [newGuest, setNewGuest] = useState(true);
  const [payment, setPayment] = useState({ amount: "", method: "cash", notes: "" });
  const [paymentFor, setPaymentFor] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const finance = ["manager", "accounting"].includes(profile?.role);
  const canBook = ["manager", "reception"].includes(profile?.role);
  const canManageGroups = canBook;
  const canReceiveGroupPayment = ["manager", "reception", "accounting"].includes(profile?.role);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: { subscription } } = db.auth.onAuthStateChange((_, s) => {
      setSession(s);
      setProfile(null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadData();
  }, [session]);

  async function loadData() {
    setLoading(true);
    setError("");
    const results = await Promise.all([
      db.from("profiles").select("*").eq("id", session.user.id).single(),
      db.from("rooms").select("*").eq("active", true).order("floor_no").order("room_number"),
      db.from("reservation_balances").select("*").order("check_in", { ascending: false }),
      db.from("guests").select("*").order("created_at", { ascending: false }),
      db.from("reservations").select("id,room_id,guest_id,reservation_code,check_in,check_out,status,hold_expires_at,adults,nightly_rate,check_in_at,check_out_at,planned_review_at,open_stay"),
      db.from("room_operations").select("room_id,status,notes,updated_at"),
      db.from("reservation_guests").select("reservation_id,guest_id,occupant_order"),
      db.from("hotel_groups").select("*").order("created_at", { ascending: false }),
      db.from("group_reservations").select("id,group_id,reservation_id,created_at"),
      db.from("group_payments").select("*").order("received_at", { ascending: false }),
      db.from("reservation_room_moves").select("*").order("moved_at", { ascending: false }),
      db.from("reservation_change_log").select("*").order("changed_at", { ascending: false }),
    ]);

    const problem = results.find(x => x.error);
    if (problem) setError(problem.error.message);

    if (results[0].data) setProfile(results[0].data);
    setRooms(results[1].data || []);
    setBalances(results[2].data || []);
    setGuests(results[3].data || []);
    setReservations(results[4].data || []);
    setRoomOps(results[5].data || []);
    if (results[6].error) setError(results[6].error.message);
    setReservationGuests(results[6].data || []);
    setGroups(results[7].data || []);
    setGroupLinks(results[8].data || []);
    setGroupPayments(results[9].data || []);
    setRoomMoves(results[10]?.data || []);
    setChangeLogs(results[11]?.data || []);
    const groupProblem = results.slice(7).find(x => x.error);
    if (groupProblem) setError(`تعذر تحميل بيانات الجروبات: ${groupProblem.error.message}`);
    setLoading(false);
  }

  async function login(e) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.target);
    const { error } = await db.auth.signInWithPassword({
      email: f.get("email"),
      password: f.get("password"),
    });
    if (error) setError(error.message);
  }

  const occupiedRoomIds = useMemo(() => {
    const t = today();
    return new Set(reservations
      .filter(r => r.status === "checked_in" && r.check_in <= t && r.check_out > t)
      .map(r => r.room_id));
  }, [reservations]);

  const filteredGuests = guests.filter(g =>
    `${g.full_name} ${g.phone || ""} ${g.identity_number || ""}`
      .toLowerCase().includes(guestSearch.toLowerCase())
  );

  const filteredBalances = balances.filter(b => {
    const guest = guests.find(g => g.id === b.guest_id);
    const room = rooms.find(r => r.id === b.room_id);
    const search = `${b.reservation_code || ""} ${guest?.full_name || ""} ${room?.room_number || ""}`;
    return search.toLowerCase().includes(bookingSearch.toLowerCase());
  });

  function openRoom(room) {
    setSelectedRoom(room);
    setSelectedGuest(null);
    setForm({ ...initialForm, check_in: today() });
    setNewGuest(true);
    setCompanions([]);
    setMessage("");
    setError("");
  }

  function openRoomForTonight(room, nextReservation) {
    setSelectedRoom(room);
    setSelectedGuest(null);
    setForm({
      ...initialForm,
      check_in: today(),
      check_out: nextReservation.check_in,
      check_in_time: "14:00",
      check_out_time: "12:00",
      notes: `إقامة ليلة واحدة قبل الحجز التالي ${nextReservation.reservation_code || ""}`.trim(),
    });
    setNewGuest(true);
    setCompanions([]);
    setBookingKind("confirmed");
    setMessage("تم تحديد فترة الإقامة حتى قبل موعد الحجز التالي. راجع موعد المغادرة قبل التأكيد.");
    setError("");
    setTab("rooms");
  }

  function roomReservations(roomId) {
    return balances.filter(b => b.room_id === roomId);
  }

  function roomGuestNames(roomId) {
    const active = reservations.find(r =>
      r.room_id === roomId &&
      r.status === "checked_in" &&
      r.check_in <= today() &&
      r.check_out > today()
    );
    if (!active) return "";
    const linked = reservationGuests
      .filter(x => x.reservation_id === active.id)
      .sort((a, b) => a.occupant_order - b.occupant_order)
      .map(x => guests.find(g => g.id === x.guest_id)?.full_name)
      .filter(Boolean);
    if (linked.length) return linked.join("، ");
    return guests.find(g => g.id === active.guest_id)?.full_name || "";
  }

  function roomGroupName(roomId) {
    const active = reservations.find(r => r.room_id === roomId && r.status === "checked_in" && r.check_in <= today() && r.check_out > today());
    if (!active) return "";
    const link = groupLinks.find(x => x.reservation_id === active.id);
    return groups.find(g => g.id === link?.group_id)?.group_name || "";
  }

  function roomGuestPhones(roomId) {
    const active = reservations.find(r =>
      r.room_id === roomId &&
      r.status === "checked_in" &&
      r.check_in <= today() &&
      r.check_out > today()
    );
    if (!active) return "";
    const linkedGuests = reservationGuests
      .filter(x => x.reservation_id === active.id)
      .sort((a, b) => a.occupant_order - b.occupant_order)
      .map(x => guests.find(g => g.id === x.guest_id))
      .filter(Boolean);
    const occupants = linkedGuests.length
      ? linkedGuests
      : [guests.find(g => g.id === active.guest_id)].filter(Boolean);
    return occupants
      .map(g => g.phone ? `${g.full_name}: ${g.phone}` : `${g.full_name}: غير مسجل`)
      .join(" · ");
  }

  async function changeReservationStatus(reservation, nextStatus) {
    if (!reservation || !canBook) return;
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const nowIso = new Date().toISOString();
      const timestampUpdate = nextStatus === "checked_in"
        ? { check_in_at: nowIso }
        : nextStatus === "checked_out"
          ? { check_out_at: nowIso }
          : {};
      const { error: reservationError } = await db
        .from("reservations")
        .update({ status: nextStatus, ...timestampUpdate, updated_by: session.user.id })
        .eq("id", reservation.id);
      if (reservationError) throw reservationError;

      if (nextStatus === "checked_out") {
        const { error: roomError } = await db.from("room_operations").upsert({
          room_id: reservation.room_id,
          status: "cleaning",
          updated_by: session.user.id,
          updated_at: new Date().toISOString()
        }, { onConflict: "room_id" });
        if (roomError) throw roomError;
        setMessage("تم تسجيل المغادرة، والغرفة أصبحت تحتاج تنظيف.");
      } else {
        const { error: roomError } = await db.from("room_operations").upsert({
          room_id: reservation.room_id,
          status: "available",
          updated_by: session.user.id,
          updated_at: new Date().toISOString()
        }, { onConflict: "room_id" });
        if (roomError) throw roomError;
        setMessage("تم تسكين النزيل بنجاح، والغرفة أصبحت مشغولة.");
      }
      await loadData();
    } catch (e) {
      setError(e.message || "تعذر تحديث حالة الإقامة.");
    }
    setLoading(false);
  }

  function guestHistory(guestId) {
    return balances.filter(b =>
      b.guest_id === guestId || reservationGuests.some(x =>
        x.reservation_id === b.reservation_id && x.guest_id === guestId
      )
    );
  }

  async function createBooking(e) {
    e.preventDefault();
    if (!selectedRoom || !canBook) return;
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (!form.check_out || form.check_out <= form.check_in) {
        throw new Error("تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول.");
      }

      const conflict = reservations.some(r =>
        r.room_id === selectedRoom.id &&
        ["pending", "confirmed", "checked_in"].includes(r.status) &&
        form.check_in < r.check_out &&
        form.check_out > r.check_in
      );

      if (conflict) throw new Error("الغرفة محجوزة بالفعل خلال هذه الفترة.");

      let guestId = selectedGuest?.id;

      if (newGuest) {
        if (!form.full_name.trim()) throw new Error("اكتب اسم النزيل.");
        const { data: guest, error: guestError } = await db
          .from("guests")
          .insert({
            full_name: form.full_name.trim(),
            phone: form.phone || null,
            identity_number: form.identity_number || null,
            notes: form.notes || null,
            created_by: session.user.id,
          })
          .select()
          .single();

        if (guestError) throw guestError;
        guestId = guest.id;
      }

      if (!guestId) throw new Error("اختر نزيلًا أو أدخل بيانات نزيل جديد.");

      const nights = Math.round(
        (new Date(form.check_out + "T12:00:00") - new Date(form.check_in + "T12:00:00")) / 86400000
      );
      const total = nights * Number(selectedRoom.nightly_rate);
      const code = "AJ-" + Date.now().toString().slice(-9);

      const { data: reservation, error: reservationError } = await db.from("reservations").insert({
        reservation_code: code,
        guest_id: guestId,
        room_id: selectedRoom.id,
        check_in: form.check_in,
        check_out: form.check_out,
        check_in_at: toIsoLocal(form.check_in, form.check_in_time),
        check_out_at: toIsoLocal(form.check_out, form.check_out_time),
        adults: Number(form.adults),
        nightly_rate: selectedRoom.nightly_rate,
        status: bookingKind,
        hold_expires_at: bookingKind === "pending" ? new Date(Date.now() + Number(holdHours) * 3600000).toISOString() : null,
        notes: form.notes || null,
        created_by: session.user.id,
        updated_by: session.user.id,
      }).select("id").single();

      if (reservationError) throw reservationError;

      const linkedGuests = [{ guest_id: guestId, occupant_order: 1 }];
      for (let i = 0; i < companions.length; i++) {
        const companion = companions[i];
        if (!companion.full_name.trim()) continue;
        const { data: companionGuest, error: companionError } = await db.from("guests").insert({
          full_name: companion.full_name.trim(),
          phone: companion.phone || null,
          identity_number: companion.identity_number || null,
          created_by: session.user.id,
        }).select("id").single();
        if (companionError) throw companionError;
        linkedGuests.push({ guest_id: companionGuest.id, occupant_order: i + 2 });
      }
      const { error: linksError } = await db.from("reservation_guests").insert(
        linkedGuests.map(g => ({ ...g, reservation_id: reservation.id }))
      );
      if (linksError) throw linksError;

      setMessage(`${bookingKind === "pending" ? "تم تسجيل الحجز المؤقت" : "تم إنشاء الحجز المؤكد"}. كود الحجز: ${code} — الإجمالي: ${cash(total)}`);
      await loadData();
    } catch (e) {
      setError(e.message || "حدث خطأ أثناء إنشاء الحجز.");
    }
    setLoading(false);
  }

  async function updatePending(id, changes, successMessage) {
    setError(""); setMessage(""); setLoading(true);
    const { error } = await db.from("reservations").update({ ...changes, updated_by: session.user.id }).eq("id", id).eq("status", "pending");
    if (error) setError(error.message); else { setMessage(successMessage); await loadData(); }
    setLoading(false);
  }

  async function setRoomOperationalStatus(roomId, status) {
    setError(""); setMessage(""); setLoading(true);
    const { error } = await db.from("room_operations").upsert({ room_id: roomId, status, updated_by: session.user.id, updated_at: new Date().toISOString() }, { onConflict: "room_id" });
    if (error) setError(error.message); else { setMessage("تم تحديث حالة الغرفة."); await loadData(); }
    setLoading(false);
  }

  const pendingReservations = reservations.filter(r => r.status === "pending");
  const overdueHolds = pendingReservations.filter(r => r.hold_expires_at && new Date(r.hold_expires_at) <= new Date());
  const operationalStatus = roomId => roomOps.find(x => x.room_id === roomId)?.status || "available";
  const statusLabel = room => {
    const op = operationalStatus(room.id);
    if (occupiedRoomIds.has(room.id)) return "مشغولة";
    if (op === "maintenance") return "صيانة";
    if (op === "cleaning") return "تحتاج تنظيف";
    const pending = pendingReservations.find(r => r.room_id === room.id && r.check_out > today());
    if (pending) return `حجز مؤقت · ${pending.check_in}`;
    // A confirmed reservation blocks availability from its arrival date through checkout.
    // It remains reserved (not occupied) until staff explicitly check the guest in.
    const confirmed = reservations.find(r =>
      r.room_id === room.id &&
      r.status === "confirmed" &&
      r.check_in <= today() &&
      r.check_out > today()
    );
    if (confirmed) return `محجوزة · ${confirmed.check_in}`;
    const future = reservations.find(r => r.room_id === room.id && r.status === "confirmed" && r.check_in > today() && r.check_out > today());
    if (future) return `محجوزة مستقبلًا · ${future.check_in}`;
    return "متاحة";
  };

  async function addPayment(e) {
    e.preventDefault();
    if (!paymentFor || !finance) return;
    setError("");
    setMessage("");
    setLoading(true);

    const { error } = await db.from("payments").insert({
      reservation_id: paymentFor,
      amount: Number(payment.amount),
      method: payment.method,
      notes: payment.notes || null,
      received_by: session.user.id,
    });

    if (error) setError(error.message);
    else {
      setMessage("تم تسجيل الدفعة بنجاح.");
      setPaymentFor(null);
      setPayment({ amount: "", method: "cash", notes: "" });
      await loadData();
    }
    setLoading(false);
  }

  const groupReservationsFor = groupId => groupLinks.filter(x => x.group_id === groupId);
  const groupTotal = group => {
    const links = groupReservationsFor(group.id);
    return links.reduce((sum, link) => {
      const b = balances.find(x => x.reservation_id === link.reservation_id);
      const r = reservations.find(x => x.id === link.reservation_id);
      if (group.pricing_mode === "per_person") {
        if (!r) return sum;
        const linkedGuests = reservationGuests.filter(x => x.reservation_id === r.id);
        const realGuestCount = linkedGuests.filter(link => {
          const guest = guests.find(item => item.id === link.guest_id);
          return guest && !String(guest.full_name || "").startsWith("حجز مجموعة ");
        }).length;
        // Keep the booked headcount when placeholder records are used before arrival.
        const count = Math.max(Number(r.adults || 1), realGuestCount);
        const nights = Math.max(0, Math.round((new Date(r.check_out + "T12:00:00") - new Date(r.check_in + "T12:00:00")) / 86400000));
        return sum + Number(group.person_nightly_rate || 0) * count * nights;
      }
      return sum + Number(b?.total_amount || (r ? Number(r.nightly_rate || 0) * Math.max(0, Math.round((new Date(r.check_out + "T12:00:00") - new Date(r.check_in + "T12:00:00")) / 86400000)) : 0));
    }, 0);
  };
  const groupPaid = groupId => groupPayments.filter(p => p.group_id === groupId).reduce((sum, p) => sum + Number(p.amount || 0), 0);

  async function createGroup(e) {
    e.preventDefault();
    if (!canManageGroups) return;
    setError(""); setMessage(""); setLoading(true);
    const payload = { group_name: groupForm.group_name.trim(), contact_name: groupForm.contact_name || null, contact_phone: groupForm.contact_phone || null, pricing_mode: groupForm.pricing_mode, person_nightly_rate: groupForm.pricing_mode === "per_person" ? Number(groupForm.person_nightly_rate) : null, notes: groupForm.notes || null, created_by: session.user.id };
    if (!payload.group_name) { setError("اكتب اسم المجموعة."); setLoading(false); return; }
    if (payload.pricing_mode === "per_person" && !(payload.person_nightly_rate >= 0)) { setError("أدخل سعر الفرد لكل ليلة."); setLoading(false); return; }
    const { data, error } = await db.from("hotel_groups").insert(payload).select().single();
    if (error) setError(error.message); else { setMessage("تم إنشاء حساب المجموعة."); setGroupForm({ group_name: "", contact_name: "", contact_phone: "", pricing_mode: "per_room", person_nightly_rate: "", notes: "" }); await loadData(); setSelectedGroup(data); }
    setLoading(false);
  }

  async function linkReservationToGroup(reservationId) {
    if (!selectedGroup || !canManageGroups || groupLinks.some(x => x.reservation_id === reservationId)) return;
    setLoading(true); setError("");
    const { error } = await db.from("group_reservations").insert({ group_id: selectedGroup.id, reservation_id: reservationId });
    if (error) setError(error.message); else { setMessage("تم ربط الحجز بحساب المجموعة."); setSelectedGroupReservations(old => old.filter(x => x !== reservationId)); await loadData(); }
    setLoading(false);
  }

  async function unlinkGroupReservation(linkId) {
    if (!canManageGroups) return;
    setLoading(true); const { error } = await db.from("group_reservations").delete().eq("id", linkId);
    if (error) setError(error.message); else { setMessage("تم فك ربط الحجز دون حذف الحجز نفسه."); await loadData(); }
    setLoading(false);
  }

  function updateGroupOccupant(roomId, index, field, value) {
    setGroupOccupants(old => {
      const current = [...(old[roomId] || [])];
      current[index] = { ...(current[index] || {}), [field]: value };
      return { ...old, [roomId]: current };
    });
  }

  async function createGroupStay(e) {
    e.preventDefault();
    if (!selectedGroup || !canManageGroups) return;
    setError(""); setMessage("");
    if (!groupStayForm.check_out || groupStayForm.check_out <= groupStayForm.check_in) {
      setError("حدد تاريخ مغادرة بعد تاريخ الوصول."); return;
    }
    if (!selectedGroupRoomIds.length) { setError("اختر غرفة واحدة على الأقل للمجموعة."); return; }
    const chosenRooms = selectedGroupRoomIds.map(id => rooms.find(r => r.id === id)).filter(Boolean);
    for (const room of chosenRooms) {
      const conflict = reservations.some(r => r.room_id === room.id && ["pending", "confirmed", "checked_in"].includes(r.status) && groupStayForm.check_in < r.check_out && groupStayForm.check_out > r.check_in);
      if (conflict) { setError(`الغرفة ${room.room_number} عليها حجز متداخل في هذه الفترة.`); return; }
      const capacity = room.room_type === "سنجل" ? 1 : room.room_type === "دبل" ? 2 : 3;
      const occupants = (groupOccupants[room.id] || []).slice(0, capacity);
    }
    setLoading(true);
    try {
      for (const room of chosenRooms) {
        const capacity = room.room_type === "سنجل" ? 1 : room.room_type === "دبل" ? 2 : 3;
        const occupants = (groupOccupants[room.id] || []).slice(0, capacity).filter(x => x?.full_name?.trim());
        const createdGuests = [];
        for (const occupant of occupants) {
          const { data: guest, error: guestError } = await db.from("guests").insert({ full_name: occupant.full_name.trim(), phone: occupant.phone || null, identity_number: occupant.identity_number || null, created_by: session.user.id }).select("id").single();
          if (guestError) throw guestError;
          createdGuests.push(guest.id);
        }
        if (!createdGuests.length) {
          const { data: placeholder, error: placeholderError } = await db.from("guests").insert({ full_name: `حجز مجموعة ${selectedGroup.group_name} - غرفة ${room.room_number}`, phone: selectedGroup.contact_phone || null, created_by: session.user.id }).select("id").single();
          if (placeholderError) throw placeholderError;
          createdGuests.push(placeholder.id);
        }
        const code = "AJ-" + Date.now().toString().slice(-7) + Math.floor(Math.random() * 90 + 10);
        const agreedRate = selectedGroup.pricing_mode === "per_person" ? Number(room.nightly_rate) : Number(groupRoomRates[room.id] || room.nightly_rate);
        const { data: reservation, error: reservationError } = await db.from("reservations").insert({ reservation_code: code, guest_id: createdGuests[0], room_id: room.id, check_in: groupStayForm.check_in, check_out: groupStayForm.check_out, check_in_at: toIsoLocal(groupStayForm.check_in, groupStayForm.check_in_time), check_out_at: toIsoLocal(groupStayForm.check_out, groupStayForm.check_out_time), adults: occupants.length || capacity, nightly_rate: agreedRate, status: "confirmed", notes: `حجز مسبق ضمن مجموعة ${selectedGroup.group_name} (${selectedGroup.group_code}) - تستكمل بيانات النزلاء عند الوصول`, created_by: session.user.id, updated_by: session.user.id }).select("id").single();
        if (reservationError) throw reservationError;
        const { error: occupantsError } = await db.from("reservation_guests").insert(createdGuests.map((guestId, index) => ({ reservation_id: reservation.id, guest_id: guestId, occupant_order: index + 1 })));
        if (occupantsError) throw occupantsError;
        const { error: groupLinkError } = await db.from("group_reservations").insert({ group_id: selectedGroup.id, reservation_id: reservation.id });
        if (groupLinkError) throw groupLinkError;
      }
      setMessage(`تم حجز ${chosenRooms.length} غرفة مسبقًا وربطها بمجموعة ${selectedGroup.group_name}. ستظهر باللون الأصفر، ويتم تسجيل النزلاء وتسكينهم عند الوصول.`);
      setSelectedGroupRoomIds([]); setGroupOccupants({});
      await loadData();
    } catch (err) {
      setError(err.message || "تعذر إكمال تسكين المجموعة. راجع الحجوزات المسجلة قبل إعادة المحاولة.");
      await loadData();
    }
    setLoading(false);
  }

  async function addGroupPayment(e) {
    e.preventDefault();
    if (!selectedGroup || !canReceiveGroupPayment || Number(groupPayment.amount) <= 0) return;
    setLoading(true); setError("");
    const { error } = await db.from("group_payments").insert({ group_id: selectedGroup.id, amount: Number(groupPayment.amount), method: groupPayment.method, reference: groupPayment.reference || null, notes: groupPayment.notes || null, received_by: session.user.id });
    if (error) setError(error.message); else { setMessage("تم تسجيل دفعة المجموعة."); setGroupPayment({ amount: "", method: "cash", reference: "", notes: "" }); await loadData(); }
    setLoading(false);
  }

  async function updateGroupStatus(status) {
    if (!selectedGroup || !canManageGroups) return;
    setLoading(true); const { error } = await db.from("hotel_groups").update({ status, updated_at: new Date().toISOString() }).eq("id", selectedGroup.id);
    if (error) setError(error.message); else { setMessage("تم تحديث حالة المجموعة."); await loadData(); setSelectedGroup({ ...selectedGroup, status }); }
    setLoading(false);
  }

  async function changeReservationRate(reservation) {
    if (!canBook) return;
    const next = window.prompt("اكتب السعر الجديد لليلة بالجنيه", String(reservation.nightly_rate));
    if (next === null || !Number.isFinite(Number(next)) || Number(next) < 0) return;
    const oldValue = { nightly_rate: Number(reservation.nightly_rate) };
    const newValue = { nightly_rate: Number(next) };
    setLoading(true); setError("");
    const { error } = await db.from("reservations").update({ nightly_rate: Number(next), updated_by: session.user.id }).eq("id", reservation.id);
    if (!error) {
      const log = await db.from("reservation_change_log").insert({ reservation_id: reservation.id, change_type: "price", old_value: oldValue, new_value: newValue, notes: "تعديل السعر المتفق عليه", changed_by: session.user.id });
      if (log.error) setError(log.error.message); else setMessage("تم تعديل سعر الحجز وحفظ التغيير في السجل.");
      await loadData();
    } else setError(error.message);
    setLoading(false);
  }

  async function extendReservation(reservation, perPersonGroup = false) {
    if (!canBook) return;
    const nextDate = window.prompt("اكتب تاريخ المغادرة الجديد بصيغة YYYY-MM-DD", reservation.check_out);
    if (!nextDate || nextDate <= reservation.check_out) return;
    const currentTime = reservation.check_out_at ? new Date(reservation.check_out_at).toTimeString().slice(0,5) : "12:00";
    const nextTime = window.prompt("وقت المغادرة الجديد بصيغة HH:MM", currentTime);
    if (!nextTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(nextTime)) return;
    const nextRate = perPersonGroup ? Number(reservation.nightly_rate) : window.prompt("سعر الليلة بعد التمديد (اتركه كما هو إذا لم يتغير)", String(reservation.nightly_rate));
    if (nextRate === null || !Number.isFinite(Number(nextRate)) || Number(nextRate) < 0) return;
    const oldValue = { check_out: reservation.check_out, check_out_at: reservation.check_out_at || null, ...(perPersonGroup ? {} : { nightly_rate: Number(reservation.nightly_rate) }) };
    const newValue = { check_out: nextDate, check_out_at: toIsoLocal(nextDate, nextTime), ...(perPersonGroup ? {} : { nightly_rate: Number(nextRate) }) };
    setLoading(true); setError("");
    const conflict = reservations.some(r => r.id !== reservation.id && r.room_id === reservation.room_id && ["pending","confirmed","checked_in"].includes(r.status) && nextDate > r.check_in && reservation.check_out < r.check_out);
    if (conflict) { setError("يوجد حجز آخر يتعارض مع فترة التمديد."); setLoading(false); return; }
    const updatePayload = { check_out: nextDate, check_out_at: toIsoLocal(nextDate, nextTime), updated_by: session.user.id };
    if (!perPersonGroup) updatePayload.nightly_rate = Number(nextRate);
    const { error } = await db.from("reservations").update(updatePayload).eq("id", reservation.id);
    if (!error) {
      const log = await db.from("reservation_change_log").insert({ reservation_id: reservation.id, change_type: "extension", old_value: oldValue, new_value: newValue, notes: "تمديد إقامة", changed_by: session.user.id });
      if (log.error) setError(log.error.message); else setMessage("تم تمديد الإقامة وتحديث حساب الحجز.");
      await loadData();
    } else setError(error.message);
    setLoading(false);
  }

  async function moveReservationRoom(reservation, perPersonGroup = false) {
    if (!canBook) return;
    const choices = rooms.filter(room => room.id !== reservation.room_id && !reservations.some(r => r.id !== reservation.id && r.room_id === room.id && ["pending","confirmed","checked_in"].includes(r.status) && reservation.check_in < r.check_out && reservation.check_out > r.check_in));
    const roomNo = window.prompt(`اكتب رقم الغرفة الجديدة من المتاح: ${choices.map(x => x.room_number).join("، ")}`);
    if (!roomNo) return;
    const target = choices.find(x => String(x.room_number) === roomNo.trim());
    if (!target) { setError("رقم الغرفة غير متاح أو غير صحيح."); return; }
    const rateText = perPersonGroup ? Number(reservation.nightly_rate) : window.prompt("السعر الجديد لليلة", String(target.nightly_rate));
    if (rateText === null || !Number.isFinite(Number(rateText)) || Number(rateText) < 0) return;
    const oldRoom = rooms.find(x => x.id === reservation.room_id);
    setLoading(true); setError("");
    const move = await db.from("reservation_room_moves").insert({ reservation_id: reservation.id, from_room_id: reservation.room_id, to_room_id: target.id, moved_at: new Date().toISOString(), old_nightly_rate: Number(reservation.nightly_rate), new_nightly_rate: Number(perPersonGroup ? reservation.nightly_rate : rateText), moved_by: session.user.id });
    if (move.error) { setError(move.error.message); setLoading(false); return; }
    const updatePayload = { room_id: target.id, updated_by: session.user.id };
    if (!perPersonGroup) updatePayload.nightly_rate = Number(rateText);
    const update = await db.from("reservations").update(updatePayload).eq("id", reservation.id);
    if (update.error) setError(update.error.message); else {
      await db.from("reservation_change_log").insert({ reservation_id: reservation.id, change_type: "room_move", old_value: { room: oldRoom?.room_number, rate: reservation.nightly_rate }, new_value: { room: target.room_number, rate: Number(rateText) }, notes: "نقل غرفة", changed_by: session.user.id });
      await db.from("room_operations").upsert({ room_id: reservation.room_id, status: "cleaning", updated_by: session.user.id }, { onConflict: "room_id" });
      await db.from("room_operations").upsert({ room_id: target.id, status: "available", updated_by: session.user.id }, { onConflict: "room_id" });
      setMessage("تم نقل الحجز للغرفة الجديدة مع حفظ التاريخ والسعر القديم والجديد."); await loadData();
    }
    setLoading(false);
  }

  async function checkInGroupReservation(reservation) {
    if (!canBook) return;
    const guest = guests.find(g => g.id === reservation.guest_id);
    const name = window.prompt("اسم النزيل الأساسي", guest?.full_name || "");
    if (!name?.trim()) return;
    const phone = window.prompt("رقم هاتف النزيل", guest?.phone || "");
    const extraNames = window.prompt("أسماء المرافقين في نفس الغرفة مفصولة بفاصلة (اتركها فارغة إذا لا يوجد)", "") || "";
    setLoading(true); setError("");
    const { error: guestError } = await db.from("guests").update({ full_name: name.trim(), phone: phone || null }).eq("id", reservation.guest_id);
    if (guestError) { setError(guestError.message); setLoading(false); return; }
    const actualCheckInAt = new Date().toISOString();
    const { error } = await db.from("reservations").update({ status: "checked_in", check_in_at: actualCheckInAt, updated_by: session.user.id }).eq("id", reservation.id);
    if (error) setError(error.message); else {
      const link = await db.from("reservation_guests").upsert({ reservation_id: reservation.id, guest_id: reservation.guest_id, occupant_order: 1 }, { onConflict: "reservation_id,guest_id" });
      if (link.error) setError(link.error.message); else {
        const names = extraNames.split(/[،,]/).map(x => x.trim()).filter(Boolean);
        for (let i = 0; i < names.length; i++) {
          const created = await db.from("guests").insert({ full_name: names[i], created_by: session.user.id }).select("id").single();
          if (created.error) { setError(created.error.message); break; }
          const linked = await db.from("reservation_guests").insert({ reservation_id: reservation.id, guest_id: created.data.id, occupant_order: i + 2 });
          if (linked.error) { setError(linked.error.message); break; }
        }
        if (!error) setMessage("تم تسجيل بيانات النزلاء وتسكينهم في الغرفة.");
      }
      await db.from("room_operations").upsert({ room_id: reservation.room_id, status: "available", updated_by: session.user.id }, { onConflict: "room_id" });
      await loadData();
    }
    setLoading(false);
  }

  if (!session) {
    return (
      <div style={styles.page}>
        <div style={{ ...styles.card, maxWidth: 400, margin: "12vh auto", padding: 28 }}>
          <h1 style={{ color: "#172b4d" }}>فندق أجياد</h1>
          <p style={styles.muted}>نظام إدارة الفندق</p>
          <form onSubmit={login}>
            <Field label="البريد الإلكتروني" name="email" type="email" required />
            <Field label="كلمة المرور" name="password" type="password" required />
            <button style={{ ...styles.button, width: "100%" }}>دخول</button>
          </form>
          {error && <p style={{ color: "red" }}>{error}</p>}
        </div>
      </div>
    );
  }

  if (!profile) {
    return <div style={styles.page}><main>{error || "جاري تحميل بيانات الحساب..."}</main></div>;
  }

  const roomStatus = room => statusLabel(room);
  const roomVisualStyle = room => {
    const st = statusLabel(room);
    const c = st === "مشغولة" ? "#16a34a" : st.includes("محجوزة") || st.includes("حجز مؤقت") ? "#eab308" : st === "تحتاج تنظيف" ? "#dc2626" : st === "صيانة" ? "#2563eb" : "#dfe4ec";
    return { ...styles.card, textAlign: "right", cursor: "pointer", color: "#202b40", border: `2px solid ${c}`, boxShadow: st === "متاحة" ? "none" : `0 0 0 1px ${c}33, 0 0 14px ${c}55`, background: st === "مشغولة" ? "#f0fdf4" : st.includes("محجوزة") || st.includes("حجز مؤقت") ? "#fefce8" : st === "تحتاج تنظيف" ? "#fef2f2" : st === "صيانة" ? "#eff6ff" : "white", transition: "all .2s ease" };
  };

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <small style={{ color: "#d8bd7b" }}>HOTEL AJIAD · AL ARISH</small>
          <h1 style={{ margin: "5px 0" }}>فندق أجياد</h1>
        </div>
        <div>
          {profile.full_name} · {profile.role}
          <button style={{ ...styles.button, marginRight: 12, background: "#a53b3b" }} onClick={() => db.auth.signOut()}>خروج</button>
        </div>
      </header>

      <nav style={styles.nav}>
        {[["home", "الرئيسية"], ["availability", "الإشغال والتوافر"], ["rooms", "الغرف"], ["bookings", "الحجوزات"], ["guests", "النزلاء"], ["groups", "الجروبات"], ...(finance ? [["money", "الحسابات"]] : [])].map(([key, label]) =>
          <Btn key={key} secondary={tab !== key} onClick={() => { setTab(key); setSelectedRoom(null); setSelectedGuest(null); }}>{label}</Btn>
        )}
        <button style={{ ...styles.button, marginRight: "auto", background: overdueHolds.length ? "#a53b3b" : "#172b4d" }} onClick={() => setTab("bookings")}>تنبيهات الحجز المؤقت ({overdueHolds.length})</button>
        <button style={styles.button} onClick={loadData}>تحديث البيانات</button>
      </nav>

      <main style={styles.main}>
        {error && <p style={{ background: "#ffe8e8", padding: 12, borderRadius: 8, color: "#a22" }}>{error}</p>}
        {message && <p style={{ background: "#e5f5e9", padding: 12, borderRadius: 8, color: "#17632b" }}>{message}</p>}
        {loading && <p style={styles.muted}>جاري تنفيذ العملية...</p>}

        {tab === "availability" && (() => {
          const occupied = rooms.filter(r => occupiedRoomIds.has(r.id));
          const available = rooms.filter(r => statusLabel(r) === "متاحة" && (availabilityType === "الكل" || r.room_type === availabilityType));
          const future = reservations.filter(r => r.status === "confirmed" && r.check_out > today()).sort((a,b) => a.check_in.localeCompare(b.check_in));
          const attention = rooms.filter(r => ["صيانة", "تحتاج تنظيف"].includes(statusLabel(r)));
          const tonightRooms = rooms.map(room => {
            const nextReservation = reservations
              .filter(r => r.room_id === room.id && r.status === "confirmed" && r.check_in > today() && r.check_out > today())
              .sort((a, b) => a.check_in.localeCompare(b.check_in))[0];
            const blockedTonight = reservations.some(r =>
              r.room_id === room.id &&
              ["pending", "confirmed", "checked_in"].includes(r.status) &&
              r.check_in <= today() && r.check_out > today()
            );
            const operational = operationalStatus(room.id);
            return nextReservation && !blockedTonight && !occupiedRoomIds.has(room.id) && operational === "available"
              ? { room, nextReservation } : null;
          }).filter(Boolean).sort((a, b) => a.nextReservation.check_in.localeCompare(b.nextReservation.check_in));
          const roomCard = (room, showNames = false) => <article key={room.id} style={roomVisualStyle(room)}>
            <b>غرفة {room.room_number}</b><p>{room.room_type} · {room.category} · {cash(room.nightly_rate)}</p>
            {showNames && <><p style={{ color: "#8a6a25", fontWeight: 700 }}>{roomGuestNames(room.id) || "اسم النزيل غير متاح"}</p><small>{roomGuestPhones(room.id)}</small></>}
            {roomGroupName(room.id) && <p style={{color:"#8a6a25",fontWeight:700}}>تابعة لمجموعة: {roomGroupName(room.id)}</p>}
            <strong>{statusLabel(room)}</strong>
            <div style={{ marginTop: 10 }}><Btn secondary onClick={() => { setTab("rooms"); openRoom(room); }}>تفاصيل الغرفة</Btn></div>
          </article>;
          return <>
            <h2>الإشغال والتوافر</h2>
            <div style={{ ...styles.grid, marginBottom: 18 }}>
              {[["الغرف المشغولة", occupied.length], ["الغرف المتاحة", rooms.filter(r => statusLabel(r) === "متاحة").length], ["حجوزات مستقبلية", future.length], ["تحتاج متابعة", attention.length]].map(([label,value]) => <article key={label} style={styles.card}><small>{label}</small><h2>{value}</h2></article>)}
            </div>
            <section style={{ marginBottom: 24 }}>
              <h3>الغرف الساكنة الآن ({occupied.length})</h3>
              {occupied.length ? <div style={styles.grid}>{occupied.map(r => roomCard(r, true))}</div> : <p style={styles.muted}>لا توجد غرف مشغولة حاليًا.</p>}
            </section>
            <section style={{ ...styles.card, marginBottom: 24, border: "1px solid #d9c28c" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <h3 style={{ margin: "0 0 6px" }}>المتاح تسكينه الليلة ({tonightRooms.length})</h3>
                  <p style={styles.muted}>غرف فاضية اليوم وعليها حجز مؤكد قادم؛ يمكنك تسكين نزيل بها حتى قبل موعد الحجز التالي.</p>
                </div>
                <Btn onClick={() => setShowTonightOnly(v => !v)}>{showTonightOnly ? "إخفاء غرف الليلة" : "عرض غرف الليلة فقط"}</Btn>
              </div>
              {showTonightOnly && (tonightRooms.length ? <div style={{ ...styles.grid, marginTop: 14 }}>{tonightRooms.map(({ room, nextReservation }) => <article key={room.id} style={{ ...roomVisualStyle(room), border: "2px solid #c6a45b", background: "#fffdf6" }}>
                <b>غرفة {room.room_number}</b>
                <p>{room.room_type} · {room.category}</p>
                <p>سعر الليلة: {cash(room.nightly_rate)}</p>
                <p>الحجز القادم: {nextReservation.check_in} إلى {nextReservation.check_out}</p>
                <p><b>المغادرة قبل: {nextReservation.check_in} الساعة 12 ظهرًا</b></p>
                <Btn onClick={() => openRoomForTonight(room, nextReservation)}>تسكين الليلة</Btn>
              </article>)}</div> : <p style={{ marginTop: 14, ...styles.muted }}>لا توجد غرف متاحة للتسكين الليلة قبل حجز قادم.</p>)}
            </section>
            <section style={{ marginBottom: 24 }}>
              <h3>الغرف الفاضية والمتاحة ({available.length})</h3>
              <label style={{ display: "block", maxWidth: 260, marginBottom: 12 }}>تصفية حسب النوع
                <select style={styles.input} value={availabilityType} onChange={e => setAvailabilityType(e.target.value)}><option>الكل</option><option>سنجل</option><option>دبل</option><option>تريبل</option></select>
              </label>
              {available.length ? <div style={styles.grid}>{available.map(r => roomCard(r))}</div> : <p style={styles.muted}>لا توجد غرف متاحة بهذا الاختيار.</p>}
            </section>
            <section style={{ marginBottom: 24 }}>
              <h3>الحجوزات المؤكدة القادمة واليوم ({future.length})</h3>
              {future.length ? <div style={styles.grid}>{future.map(r => {
                const room = rooms.find(x => x.id === r.room_id);
                const guest = guests.find(x => x.id === r.guest_id);
                const canCheckInNow = canBook && r.status === "confirmed" && r.check_in <= today() && r.check_out > today();
                return <article key={r.id} style={{ ...styles.card, borderRight: "4px solid #c6a45b" }}>
                  <b>غرفة {room?.room_number || "—"}</b>
                  <p>{guest?.full_name || "النزيل"}</p>
                  <p>الوصول: {r.check_in} · المغادرة: {r.check_out}</p>
                  <strong>متبقي {Math.max(0, Math.ceil((new Date(r.check_in + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000))} يوم</strong>
                  {canCheckInNow && <div style={{ marginTop: 10 }}><Btn onClick={() => changeReservationStatus(r, "checked_in")}>تسكين الآن</Btn></div>}
                </article>;
              })}</div> : <p style={styles.muted}>لا توجد حجوزات مستقبلية مؤكدة.</p>}
            </section>
            <section>
              <h3>الصيانة والغرف التي تحتاج تنظيف ({attention.length})</h3>
              {attention.length ? <div style={styles.grid}>{attention.map(r => <article key={r.id} style={styles.card}><b>غرفة {r.room_number}</b><p>{r.room_type} · {statusLabel(r)}</p><Btn secondary onClick={() => { setTab("rooms"); openRoom(r); }}>فتح الغرفة</Btn></article>)}</div> : <p style={styles.muted}>لا توجد غرف تحتاج متابعة.</p>}
            </section>
          </>;
        })()}

        {tab === "home" && (
          <>
            <h2>لوحة التحكم</h2>
            <div style={{ ...styles.grid, gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))" }}>
              {[
                ["إجمالي الغرف", rooms.length],
                ["مشغولة الآن", occupiedRoomIds.size],
                ["متاحة الآن", rooms.filter(r => statusLabel(r) === "متاحة").length],
                ["حجوزات مؤقتة", pendingReservations.length],
              ].map(([label, value]) =>
                <article style={styles.card} key={label}><small>{label}</small><h2>{value}</h2></article>
              )}
            </div>
            {[1, 2, 3, 4, 5].map(floor => (
              <section key={floor}>
                <h3>الدور {floor}</h3>
                <div style={styles.grid}>
                  {rooms.filter(r => Number(r.floor_no) === floor).map(room => (
                    <button key={room.id} onClick={() => openRoom(room)} style={roomVisualStyle(room)}>
                      <b>غرفة {room.room_number}</b>
                      <p>{room.room_type} · {room.category}</p>
                      {roomGroupName(room.id) && <p style={{ margin: "4px 0", color: "#8a6a25", fontWeight: 700 }}>تابعة لمجموعة: {roomGroupName(room.id)}</p>}
                      {roomGuestNames(room.id) && <p style={{ margin: "4px 0", color: "#8a6a25", fontWeight: 700 }}>{roomGuestNames(room.id)}</p>}
                      {roomGuestPhones(room.id) && <p style={{ margin: "4px 0", color: "#526174", fontSize: 13, direction: "rtl" }}>☎ {roomGuestPhones(room.id)}</p>}
                      <strong style={{ color: statusLabel(room) === "مشغولة" ? "#15803d" : statusLabel(room).includes("محجوزة") || statusLabel(room).includes("حجز مؤقت") ? "#a16207" : statusLabel(room) === "تحتاج تنظيف" ? "#b91c1c" : statusLabel(room) === "صيانة" ? "#1d4ed8" : "#21834a" }}>{roomStatus(room)}</strong>
                      <p>{cash(room.nightly_rate)}</p>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}

        {tab === "rooms" && !selectedRoom && (
          <>
            <h2>الغرف حسب الدور</h2>
            {[1, 2, 3, 4, 5].map(floor => (
              <section key={floor}>
                <h3>الدور {floor}</h3>
                <div style={styles.grid}>
                  {rooms.filter(r => Number(r.floor_no) === floor).map(room => (
                    <button key={room.id} onClick={() => openRoom(room)} style={roomVisualStyle(room)}>
                      <b>غرفة {room.room_number}</b>
                      <p>{room.room_type} · {room.category}</p>
                      {roomGroupName(room.id) && <p style={{ margin: "4px 0", color: "#8a6a25", fontWeight: 700 }}>تابعة لمجموعة: {roomGroupName(room.id)}</p>}
                      {roomGuestNames(room.id) && <p style={{ margin: "4px 0", color: "#8a6a25", fontWeight: 700 }}>{roomGuestNames(room.id)}</p>}
                      <strong>{roomStatus(room)}</strong>
                      <p>{cash(room.nightly_rate)}</p>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}

        {tab === "rooms" && selectedRoom && (
          <section style={styles.card}>
            <Btn secondary onClick={() => setSelectedRoom(null)}>رجوع للغرف</Btn>
            <h2>غرفة {selectedRoom.room_number}</h2>
            {(() => {
              const todayReservation = reservations.find(r =>
                r.room_id === selectedRoom.id &&
                ["confirmed", "checked_in"].includes(r.status) &&
                r.check_in <= today() && r.check_out > today()
              );
              if (!todayReservation) return null;
              const linkedGuests = reservationGuests
                .filter(x => x.reservation_id === todayReservation.id)
                .sort((a, b) => a.occupant_order - b.occupant_order)
                .map(x => guests.find(g => g.id === x.guest_id))
                .filter(Boolean);
              const occupants = linkedGuests.length
                ? linkedGuests
                : [guests.find(g => g.id === todayReservation.guest_id)].filter(Boolean);
              return (
                <div style={{ ...styles.card, marginBottom: 14, borderRight: "4px solid #c6a45b" }}>
                  <h3 style={{ marginTop: 0 }}>بيانات النزلاء</h3>
                  {occupants.length ? occupants.map((guest, index) => (
                    <div key={guest.id} style={{ padding: "10px 0", borderBottom: index < occupants.length - 1 ? "1px solid #e7e9ef" : 0 }}>
                      <b>{occupants.length > 1 ? `النزيل ${index + 1}: ` : ""}{guest.full_name}</b>
                      <p style={{ margin: "6px 0" }}>رقم التليفون: {guest.phone || "غير مسجل"}</p>
                      <p style={{ margin: "6px 0" }}>رقم الهوية: {guest.identity_number || "غير مسجل"}</p>
                    </div>
                  )) : <p>لا توجد بيانات نزلاء مرتبطة بهذا الحجز.</p>}
                  <p>الإقامة: {todayReservation.check_in} إلى {todayReservation.check_out}</p>
                  {canBook && <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{todayReservation.status === "confirmed" ? <Btn onClick={() => changeReservationStatus(todayReservation, "checked_in")}>تسكين الآن</Btn> : <Btn onClick={() => changeReservationStatus(todayReservation, "checked_out")}>تسجيل المغادرة</Btn>}<Btn secondary onClick={() => changeReservationRate(todayReservation)}>تعديل السعر</Btn><Btn secondary onClick={() => extendReservation(todayReservation)}>تجديد الإقامة</Btn><Btn secondary onClick={() => moveReservationRoom(todayReservation)}>نقل غرفة</Btn></div>}
                </div>
              );
            })()}
            <div style={styles.grid}>
              <p>الدور: {selectedRoom.floor_no}</p>
              <p>النوع: {selectedRoom.room_type}</p>
              <p>الفئة: {selectedRoom.category}</p>
              <p>السعر: {cash(selectedRoom.nightly_rate)}</p>
              <p>الحالة الحالية: {roomStatus(selectedRoom)}</p>
              <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: "#f8fafc" }}>
                <b>ألوان حالة الغرف</b><p style={{ margin: "6px 0", fontSize: 13 }}><span style={{color:"#16a34a"}}>● أخضر: مشغولة</span> · <span style={{color:"#ca8a04"}}>● أصفر: محجوزة</span> · <span style={{color:"#dc2626"}}>● أحمر: تحتاج تنظيف</span> · <span style={{color:"#2563eb"}}>● أزرق: صيانة</span></p>
              </div>
            </div>
            {canBook && !occupiedRoomIds.has(selectedRoom.id) && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
              <Btn secondary onClick={() => setRoomOperationalStatus(selectedRoom.id, "available")}>متاحة</Btn>
              <Btn secondary onClick={() => setRoomOperationalStatus(selectedRoom.id, "cleaning")}>تحتاج تنظيف</Btn>
              <Btn secondary onClick={() => setRoomOperationalStatus(selectedRoom.id, "maintenance")}>صيانة</Btn>
            </div>}

            {canBook && (
              <>
                <h3>إنشاء حجز جديد</h3>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
                  <Btn secondary onClick={() => { setNewGuest(true); setSelectedGuest(null); }}>نزيل جديد</Btn>
                  <Btn secondary onClick={() => { setNewGuest(false); setSelectedGuest(null); }}>اختيار نزيل سابق</Btn>
                </div>

                {!newGuest && (
                  <>
                    <Field label="ابحث عن نزيل بالاسم أو الهاتف أو الرقم القومي" value={guestSearch} onChange={e => setGuestSearch(e.target.value)} placeholder="اكتب بيانات النزيل" />
                    <div style={styles.grid}>
                      {filteredGuests.slice(0, 8).map(g => (
                        <button key={g.id} style={{ ...styles.card, textAlign: "right", border: selectedGuest?.id === g.id ? "2px solid #b28b3b" : "1px solid #ddd" }} onClick={() => setSelectedGuest(g)}>
                          <b>{g.full_name}</b><p>{g.phone || "بدون هاتف"}</p>
                          <small>{g.identity_number || ""}</small>
                        </button>
                      ))}
                    </div>
                    {selectedGuest && <p>النزيل المختار: <b>{selectedGuest.full_name}</b></p>}
                  </>
                )}

                <div style={{ ...styles.card, maxWidth: 650, marginBottom: 14 }}>
                  <b>نوع الحجز</b>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                    <Btn secondary={bookingKind !== "confirmed"} onClick={() => setBookingKind("confirmed")}>حجز مؤكد</Btn>
                    <Btn secondary={bookingKind !== "pending"} onClick={() => setBookingKind("pending")}>حجز مؤقت</Btn>
                  </div>
                  {bookingKind === "pending" && <label style={{ display: "block", marginTop: 12 }}>التنبيه بعد
                    <select style={styles.input} value={holdHours} onChange={e => setHoldHours(e.target.value)}><option value="0.5">نصف ساعة</option><option value="1">ساعة</option><option value="2">ساعتين</option><option value="3">3 ساعات</option><option value="4">4 ساعات</option></select>
                    <small>لن يُلغى الحجز تلقائيًا بعد انتهاء المهلة؛ سيظهر تنبيه فقط.</small>
                  </label>}
                </div>
                <form onSubmit={createBooking} style={{ maxWidth: 650 }}>
                  {newGuest && <>
                    <Field label="اسم النزيل" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required />
                    <Field label="رقم الهاتف" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                    <Field label="الرقم القومي / رقم الهوية" value={form.identity_number} onChange={e => setForm({ ...form, identity_number: e.target.value })} />
                  </>}
                  {(() => {
                    const capacity = selectedRoom.room_type === "سنجل" ? 1 : selectedRoom.room_type === "دبل" ? 2 : 3;
                    const slots = capacity - 1;
                    return slots > 0 ? <section style={{ ...styles.card, margin: "12px 0" }}>
                      <h3>بيانات المرافقين ({capacity} أفراد كحد أقصى)</h3>
                      {Array.from({ length: slots }, (_, i) => (
                        <div key={i} style={{ borderTop: "1px solid #e7e9ef", paddingTop: 10, marginTop: 10 }}>
                          <b>النزيل رقم {i + 2}</b>
                          <Field label="الاسم" value={companions[i]?.full_name || ""} onChange={e => setCompanions(old => { const next = [...old]; next[i] = { ...(next[i] || {}), full_name: e.target.value }; return next; })} />
                          <Field label="رقم الهاتف" value={companions[i]?.phone || ""} onChange={e => setCompanions(old => { const next = [...old]; next[i] = { ...(next[i] || {}), phone: e.target.value }; return next; })} />
                          <Field label="رقم الهوية" value={companions[i]?.identity_number || ""} onChange={e => setCompanions(old => { const next = [...old]; next[i] = { ...(next[i] || {}), identity_number: e.target.value }; return next; })} />
                        </div>
                      ))}
                      <small style={styles.muted}>يمكن ترك بيانات المرافق فارغة إذا لم يكن هناك نزيل إضافي.</small>
                    </section> : null;
                  })()}
                  <Field label="تاريخ الوصول" type="date" value={form.check_in} onChange={e => setForm({ ...form, check_in: e.target.value })} required />
                  <Field label="وقت الوصول" type="time" value={form.check_in_time} onChange={e => setForm({ ...form, check_in_time: e.target.value })} required />
                  <Field label="تاريخ المغادرة" type="date" min={form.check_in} value={form.check_out} onChange={e => setForm({ ...form, check_out: e.target.value })} required />
                  <Field label="وقت المغادرة" type="time" value={form.check_out_time} onChange={e => setForm({ ...form, check_out_time: e.target.value })} required />
                  <Field label="عدد الأفراد" type="number" min="1" value={form.adults} onChange={e => setForm({ ...form, adults: e.target.value })} required />
                  <label>ملاحظات الحجز<input style={styles.input} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
                  {form.check_out > form.check_in && (
                    <p>عدد الليالي: {Math.round((new Date(form.check_out + "T12:00:00") - new Date(form.check_in + "T12:00:00")) / 86400000)} · الإجمالي: {cash(Math.round((new Date(form.check_out + "T12:00:00") - new Date(form.check_in + "T12:00:00")) / 86400000) * Number(selectedRoom.nightly_rate))}</p>
                  )}
                  <button style={styles.button} disabled={loading}>{bookingKind === "pending" ? "تسجيل حجز مؤقت" : "تأكيد الحجز"}</button>
                </form>
              </>
            )}

            <h3>سجل نقل الغرف</h3>
            {roomMoves.filter(m => m.from_room_id === selectedRoom.id || m.to_room_id === selectedRoom.id).map(m => <p key={m.id} style={{borderBottom:"1px solid #eee",padding:6}}>{new Date(m.moved_at).toLocaleString("ar-EG")} · {rooms.find(x=>x.id===m.from_room_id)?.room_number} ← {rooms.find(x=>x.id===m.to_room_id)?.room_number} · {cash(m.old_nightly_rate)} إلى {cash(m.new_nightly_rate)}</p>)}
            <h3>حجوزات هذه الغرفة</h3>
            {roomReservations(selectedRoom.id).map(b => (
              <article key={b.reservation_id} style={{ ...styles.card, marginBottom: 8 }}>
                <b>{b.reservation_code}</b>
                <p>{b.check_in} ← {b.check_out}</p>
                <p>الإجمالي {cash(b.total_amount)} · المدفوع {cash(b.paid_amount)} · المتبقي {cash(b.balance)}</p>
              </article>
            ))}
          </section>
        )}

        {tab === "bookings" && (
          <>
            <h2>الحجوزات والأرصدة</h2>
            <section style={{ ...styles.card, marginBottom: 18 }}>
              <h3>عرض الحجوزات حسب اليوم</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                {[
                  ["all", "كل الأيام"],
                  ["today", "النهارده"],
                  ["tomorrow", "بكره"],
                  ["after", "بعد بكره"],
                  ["custom", "اختيار تاريخ"],
                ].map(([value, label]) => <button key={value} onClick={() => setBookingDateFilter(value)} style={{ ...styles.button, background: bookingDateFilter === value ? "#172b4d" : "#e9edf4", color: bookingDateFilter === value ? "white" : "#172b4d" }}>{label}</button>)}
              </div>
              {bookingDateFilter === "custom" && <Field label="اختر تاريخ الوصول" type="date" value={customBookingDate} onChange={e => setCustomBookingDate(e.target.value)} />}
              <p style={styles.muted}>اختيار اليوم يعرض الحجوزات التي يبدأ وصولها في هذا التاريخ. حجوزات الجروبات ستظهر منفصلة باسم كل مجموعة.</p>
            </section>
            <section style={{ ...styles.card, marginBottom: 18 }}>
              <h3>الحجوزات المؤقتة والتنبيهات</h3>
              {pendingReservations.length === 0 && <p style={styles.muted}>لا توجد حجوزات مؤقتة حاليًا.</p>}
              {pendingReservations.map(r => {
                const g = guests.find(x => x.id === r.guest_id); const rm = rooms.find(x => x.id === r.room_id);
                const late = r.hold_expires_at && new Date(r.hold_expires_at) <= new Date();
                return <article key={r.id} style={{ borderRight: `4px solid ${late ? "#b04444" : "#c6a45b"}`, padding: 10, borderBottom: "1px solid #eee" }}>
                  <b>{g?.full_name || "نزيل"} · غرفة {rm?.room_number || "—"}</b>
                  <p>الكود: {r.reservation_code} · الوصول {r.check_in} · المغادرة {r.check_out}</p>
                  <p style={{ color: late ? "#b04444" : "#8a6a25" }}>{late ? "انتهت مهلة المتابعة — الحجز ما زال محفوظًا ولم يُلغَ" : `موعد التنبيه: ${new Date(r.hold_expires_at).toLocaleString("ar-EG")}`}</p>
                  {canBook && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn onClick={() => updatePending(r.id, { status: "confirmed", hold_expires_at: null }, "تم تأكيد الحجز.")}>تأكيد الحجز</Btn>
                    <Btn secondary onClick={() => updatePending(r.id, { status: "cancelled", hold_expires_at: null }, "تم إلغاء الحجز المؤقت.")}>إلغاء الحجز</Btn>
                    <Btn secondary onClick={() => updatePending(r.id, { hold_expires_at: new Date(Date.now() + 2 * 3600000).toISOString() }, "تم تمديد مهلة التنبيه ساعتين.")}>تمديد ساعتين</Btn>
                  </div>}
                </article>;
              })}
            </section>
            <Field label="بحث بكود الحجز أو اسم النزيل أو رقم الغرفة أو اسم المجموعة" value={bookingSearch} onChange={e => setBookingSearch(e.target.value)} />
            {(() => {
              const offsetDate = days => { const d = new Date(); d.setHours(12,0,0,0); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
              const targetDate = bookingDateFilter === "today" ? today() : bookingDateFilter === "tomorrow" ? offsetDate(1) : bookingDateFilter === "after" ? offsetDate(2) : bookingDateFilter === "custom" ? customBookingDate : null;
              const linkedReservationIds = new Set(groupLinks.map(x => x.reservation_id));
              const matchesDate = r => !targetDate || r?.check_in === targetDate;
              const matchesSearch = (r, b) => { const guest = guests.find(g => g.id === (r?.guest_id || b?.guest_id)); const room = rooms.find(x => x.id === (r?.room_id || b?.room_id)); return `${r?.reservation_code || b?.reservation_code || ""} ${guest?.full_name || ""} ${room?.room_number || ""}`.toLowerCase().includes(bookingSearch.toLowerCase()); };
              const individualBalances = balances.filter(b => { const r = reservations.find(x => x.id === b.reservation_id); return !linkedReservationIds.has(b.reservation_id) && matchesDate(r || b) && matchesSearch(r, b); });
              const groupCards = groups.map(group => {
                const links = groupLinks.filter(link => link.group_id === group.id);
                const rows = links.map(link => ({ link, reservation: reservations.find(r => r.id === link.reservation_id), balance: balances.find(b => b.reservation_id === link.reservation_id) })).filter(x => x.reservation && matchesDate(x.reservation) && matchesSearch(x.reservation, x.balance));
                return { group, rows };
              }).filter(x => x.rows.length);
              return <>
                <section style={{ ...styles.card, marginTop: 18 }}>
                  <h3>الحجوزات الفردية ({individualBalances.length})</h3>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", background: "white", borderCollapse: "collapse", minWidth: 750 }}>
                      <thead><tr>{["الكود", "النزيل", "الغرفة", "الوصول", "المغادرة", "الإجمالي", "المدفوع", "المتبقي", "التحصيل", "الإجراء"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #ddd" }}>{x}</th>)}</tr></thead>
                      <tbody>
                        {individualBalances.map(b => {
                          const guest = guests.find(g => g.id === b.guest_id); const room = rooms.find(r => r.id === b.room_id); const reservation = reservations.find(r => r.id === b.reservation_id);
                          return <tr key={b.reservation_id}>
                            <td>{b.reservation_code}</td><td>{guest?.full_name || "—"}</td><td>{room?.room_number || "—"}</td><td>{b.check_in}</td><td>{b.check_out}</td>
                            <td>{cash(b.total_amount)}</td><td>{cash(b.paid_amount)}</td><td>{cash(b.balance)}</td>
                            <td>{finance && Number(b.balance) > 0 ? <Btn onClick={() => { setPaymentFor(b.reservation_id); setPayment({ amount: String(b.balance), method: "cash", notes: "" }); }}>تسجيل دفعة</Btn> : "—"}</td>
                            <td>{canBook && reservation?.status === "confirmed" && reservation.check_in <= today() && reservation.check_out > today() ? <Btn onClick={() => changeReservationStatus(reservation, "checked_in")}>تسكين الآن</Btn> : reservation?.status === "checked_in" ? "تم التسكين" : "—"}</td>
                          </tr>;
                        })}
                      </tbody>
                    </table>
                  </div>
                  {individualBalances.length === 0 && <p style={styles.muted}>لا توجد حجوزات فردية في هذا اليوم.</p>}
                </section>
                <section style={{ ...styles.card, marginTop: 18, borderTop: "4px solid #c6a45b" }}>
                  <h3>حجوزات الجروبات ({groupCards.length})</h3>
                  {groupCards.length === 0 && <p style={styles.muted}>لا توجد حجوزات جروبات في التاريخ المحدد.</p>}
                  {groupCards.map(({ group, rows }) => <article key={group.id} style={{ ...styles.card, marginTop: 12, borderRight: "4px solid #c6a45b" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                      <div><small style={styles.muted}>{group.group_code}</small><h3 style={{ margin: "5px 0" }}>{group.group_name}</h3><p style={styles.muted}>{group.contact_name || "بدون مسؤول"} · {group.contact_phone || "بدون هاتف"}</p></div>
                      <Btn secondary onClick={() => { setSelectedGroup(group); setTab("groups"); }}>فتح حساب المجموعة</Btn>
                    </div>
                    <p><b>{rows.length}</b> حجز/غرفة ظاهرة حسب التاريخ · {group.pricing_mode === "per_person" ? `المحاسبة بالفرد (${cash(group.person_nightly_rate)} للفرد/ليلة)` : "المحاسبة بسعر الغرفة"}</p>
                    <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}><thead><tr>{["كود الحجز", "النزيل", "الغرفة", "الوصول", "المغادرة", "حالة الحجز", "قيمة الحجز"].map(x => <th key={x} style={{ padding: 8, borderBottom: "1px solid #ddd", textAlign: "right" }}>{x}</th>)}</tr></thead><tbody>
                      {rows.map(({ link, reservation, balance }) => { const guest = guests.find(g => g.id === reservation.guest_id); const room = rooms.find(r => r.id === reservation.room_id); return <tr key={link.id}><td>{reservation.reservation_code}</td><td>{guest?.full_name || "—"}</td><td>{room?.room_number || "—"}</td><td>{reservation.check_in}</td><td>{reservation.check_out}</td><td>{reservation.status === "checked_in" ? "تم التسكين" : reservation.status === "confirmed" ? "حجز مؤكد" : reservation.status}</td><td>{group.pricing_mode === "per_person" ? "سعر الفرد" : cash(balance?.total_amount || 0)}</td></tr>; })}
                    </tbody></table></div>
                  </article>)}
                </section>
              </>;
            })()}
            {paymentFor && finance && (
              <form onSubmit={addPayment} style={{ ...styles.card, maxWidth: 450, marginTop: 20 }}>
                <h3>تسجيل دفعة</h3>
                <Field label="المبلغ" type="number" min="0.01" step="0.01" value={payment.amount} onChange={e => setPayment({ ...payment, amount: e.target.value })} required />
                <label>طريقة الدفع<select style={styles.input} value={payment.method} onChange={e => setPayment({ ...payment, method: e.target.value })}><option value="cash">نقدي</option><option value="instapay">إنستاباي</option><option value="vodafone_cash">فودافون كاش</option><option value="bank_transfer">تحويل بنكي</option></select></label>
                <Field label="ملاحظات" value={payment.notes} onChange={e => setPayment({ ...payment, notes: e.target.value })} />
                <Btn>حفظ الدفعة</Btn><span style={{ marginRight: 8 }}><Btn secondary onClick={() => setPaymentFor(null)}>إلغاء</Btn></span>
              </form>
            )}
          </>
        )}

        {tab === "guests" && !selectedGuest && (
          <>
            <h2>النزلاء</h2>
            <Field label="بحث بالاسم أو الهاتف أو الرقم القومي" value={guestSearch} onChange={e => setGuestSearch(e.target.value)} />
            <div style={styles.grid}>
              {filteredGuests.map(g => (
                <button key={g.id} style={roomVisualStyle(room)} onClick={() => setSelectedGuest(g)}>
                  <b>{g.full_name}</b><p>{g.phone || "—"}</p><small>{g.identity_number || "—"}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === "guests" && selectedGuest && (
          <section style={styles.card}>
            <Btn secondary onClick={() => setSelectedGuest(null)}>رجوع للنزلاء</Btn>
            <h2>{selectedGuest.full_name}</h2>
            <p>الهاتف: {selectedGuest.phone || "—"}</p>
            <p>رقم الهوية: {selectedGuest.identity_number || "—"}</p>
            <h3>سجل الإقامات والحجوزات</h3>
            {guestHistory(selectedGuest.id).length === 0 && <p>لا توجد حجوزات سابقة مسجلة.</p>}
            {guestHistory(selectedGuest.id).map(b => {
              const room = rooms.find(r => r.id === b.room_id);
              return <article key={b.reservation_id} style={{ ...styles.card, marginBottom: 10 }}>
                <b>حجز {b.reservation_code}</b>
                <p>الغرفة: {room?.room_number || "—"} · الوصول: {b.check_in} · المغادرة: {b.check_out}</p>
                <p>الإجمالي: {cash(b.total_amount)} · المدفوع: {cash(b.paid_amount)} · المتبقي: {cash(b.balance)}</p>
                {canBook && <Btn onClick={() => { setSelectedGuest(null); setSelectedRoom(null); setTab("rooms"); setGuestSearch(selectedGuest.full_name); }}>حجز جديد لهذا النزيل</Btn>}
              </article>;
            })}
          </section>
        )}

        {tab === "groups" && !selectedGroup && (
          <>
            <h2>حسابات الجروبات</h2>
            <div style={styles.grid}>
              <article style={styles.card}><small>إجمالي الجروبات</small><h2>{groups.length}</h2></article>
              <article style={styles.card}><small>جروبات نشطة</small><h2>{groups.filter(g => g.status === "active").length}</h2></article>
            </div>
            <Field label="بحث باسم المجموعة أو الكود أو الهاتف" value={groupSearch} onChange={e => setGroupSearch(e.target.value)} />
            <div style={styles.grid}>
              {groups.filter(g => `${g.group_name} ${g.group_code} ${g.contact_phone || ""}`.toLowerCase().includes(groupSearch.toLowerCase())).map(g => (
                <button key={g.id} onClick={() => setSelectedGroup(g)} style={{ ...styles.card, textAlign: "right", cursor: "pointer", color: "#202b40", borderTop: "3px solid #c6a45b" }}>
                  <b>{g.group_name}</b><p style={styles.muted}>{g.group_code}</p><p>{g.contact_name || "بدون مسؤول"} · {g.contact_phone || "—"}</p><strong>{g.status === "active" ? "نشطة" : g.status === "completed" ? "مكتملة" : "ملغاة"}</strong><p>الإجمالي: {cash(groupTotal(g))}</p>
                </button>
              ))}
            </div>
            {groups.length === 0 && <p style={styles.muted}>لا توجد مجموعات مسجلة بعد.</p>}
            {canManageGroups && <form onSubmit={createGroup} style={{ ...styles.card, maxWidth: 650, marginTop: 22 }}>
              <h3>إنشاء حساب مجموعة جديد</h3>
              <Field label="اسم الشركة / المجموعة" value={groupForm.group_name} onChange={e => setGroupForm({ ...groupForm, group_name: e.target.value })} required />
              <Field label="اسم مسؤول المجموعة" value={groupForm.contact_name} onChange={e => setGroupForm({ ...groupForm, contact_name: e.target.value })} />
              <Field label="رقم الهاتف" value={groupForm.contact_phone} onChange={e => setGroupForm({ ...groupForm, contact_phone: e.target.value })} />
              <label style={{ display: "block" }}>طريقة التسعير<select style={styles.input} value={groupForm.pricing_mode} onChange={e => setGroupForm({ ...groupForm, pricing_mode: e.target.value })}><option value="per_room">سعر الغرفة لكل ليلة</option><option value="per_person">سعر الفرد لكل ليلة</option></select></label>
              {groupForm.pricing_mode === "per_person" && <Field label="سعر الفرد لكل ليلة (جنيه)" type="number" min="0" step="0.01" value={groupForm.person_nightly_rate} onChange={e => setGroupForm({ ...groupForm, person_nightly_rate: e.target.value })} required />}
              <label style={{ display: "block" }}>ملاحظات<textarea style={styles.input} value={groupForm.notes} onChange={e => setGroupForm({ ...groupForm, notes: e.target.value })} /></label>
              <Btn>إنشاء المجموعة</Btn>
            </form>}
          </>
        )}

        {tab === "groups" && selectedGroup && (() => {
          const linked = groupReservationsFor(selectedGroup.id);
          const total = groupTotal(selectedGroup); const paid = groupPaid(selectedGroup.id); const due = total - paid;
          const availableReservations = reservations.filter(r => !groupLinks.some(x => x.reservation_id === r.id) && !["cancelled"].includes(r.status));
          return <>
            <Btn secondary onClick={() => { setSelectedGroup(null); setSelectedGroupReservations([]); }}>رجوع للجروبات</Btn>
            <section style={{ ...styles.card, marginTop: 14, borderTop: "4px solid #c6a45b" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><div><small style={styles.muted}>{selectedGroup.group_code}</small><h2 style={{ margin: "5px 0" }}>{selectedGroup.group_name}</h2><p>{selectedGroup.contact_name || "—"} · {selectedGroup.contact_phone || "—"}</p><p>التسعير: {selectedGroup.pricing_mode === "per_person" ? `سعر الفرد ${cash(selectedGroup.person_nightly_rate)} / ليلة` : "سعر الغرفة لكل ليلة"}</p></div>
              {canManageGroups && <label>حالة المجموعة<select style={{ ...styles.input, minWidth: 150 }} value={selectedGroup.status} onChange={e => updateGroupStatus(e.target.value)}><option value="active">نشطة</option><option value="completed">مكتملة</option><option value="cancelled">ملغاة</option></select></label>}</div>
              <div style={styles.grid}><article style={styles.card}><small>إجمالي الحساب</small><h2>{cash(total)}</h2></article><article style={styles.card}><small>المدفوع</small><h2>{cash(paid)}</h2></article><article style={styles.card}><small>{due >= 0 ? "المتبقي" : "رصيد زائد"}</small><h2>{cash(Math.abs(due))}</h2></article><article style={styles.card}><small>عدد الحجوزات المرتبطة</small><h2>{linked.length}</h2></article></div>
            </section>
            {canManageGroups && <section style={{ ...styles.card, marginTop: 16, borderTop: "4px solid #c6a45b" }}>
              <h3>حجز غرف للمجموعة مسبقًا</h3>
              <p style={styles.muted}>اختر الغرف وتواريخ الإقامة والسعر المتفق عليه. يمكنك ترك بيانات النزلاء فارغة وإضافتها عند وصول المجموعة؛ الغرف ستظهر محجوزة باللون الأصفر.</p>
              <form onSubmit={createGroupStay}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
                  <Field label="تاريخ الوصول" type="date" value={groupStayForm.check_in} onChange={e => setGroupStayForm({ ...groupStayForm, check_in: e.target.value })} required />
                  <Field label="وقت الوصول" type="time" value={groupStayForm.check_in_time} onChange={e => setGroupStayForm({ ...groupStayForm, check_in_time: e.target.value })} required />
                  <Field label="تاريخ المغادرة" type="date" value={groupStayForm.check_out} onChange={e => setGroupStayForm({ ...groupStayForm, check_out: e.target.value })} required />
                  <Field label="وقت المغادرة" type="time" value={groupStayForm.check_out_time} onChange={e => setGroupStayForm({ ...groupStayForm, check_out_time: e.target.value })} required />
                </div>
                <h4>اختيار الغرف المتاحة</h4>
                <div style={styles.grid}>{rooms.filter(room => !reservations.some(r => r.room_id === room.id && ["pending", "confirmed", "checked_in"].includes(r.status) && groupStayForm.check_in < r.check_out && groupStayForm.check_out > r.check_in)).map(room => <label key={room.id} style={{ ...styles.card, display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}><input type="checkbox" checked={selectedGroupRoomIds.includes(room.id)} onChange={e => setSelectedGroupRoomIds(old => e.target.checked ? [...old, room.id] : old.filter(id => id !== room.id))} /><span><b>غرفة {room.room_number}</b><br/><small>{room.room_type} · {room.category}{selectedGroup.pricing_mode === "per_room" ? ` · ${cash(room.nightly_rate)} للغرفة` : " · المحاسبة بسعر الفرد"}</small></span></label>)}</div>
                {selectedGroupRoomIds.map(roomId => { const room = rooms.find(x => x.id === roomId); const capacity = room?.room_type === "سنجل" ? 1 : room?.room_type === "دبل" ? 2 : 3; return <section key={roomId} style={{ ...styles.card, marginTop: 12 }}><h4>بيانات اختيارية لنزلاء غرفة {room?.room_number} ({capacity} أماكن)</h4>{selectedGroup.pricing_mode === "per_room" ? <Field label="السعر المتفق عليه للغرفة / الليلة" type="number" min="0" step="0.01" value={groupRoomRates[roomId] ?? room?.nightly_rate ?? ""} onChange={e => setGroupRoomRates(old => ({ ...old, [roomId]: e.target.value }))} /> : <p style={styles.muted}>التسعير لهذه المجموعة بالفرد: {cash(selectedGroup.person_nightly_rate)} للفرد في الليلة. لن يظهر أو يُستخدم سعر الغرفة في حساب المجموعة.</p>}{Array.from({ length: capacity }, (_, index) => <div key={index} style={{ borderTop: index ? "1px solid #eee" : 0, paddingTop: 8, marginTop: 8 }}><b>{index === 0 ? "النزيل الأساسي" : `النزيل ${index + 1} (اختياري)`}</b><Field label="الاسم" value={groupOccupants[roomId]?.[index]?.full_name || ""} onChange={e => updateGroupOccupant(roomId, index, "full_name", e.target.value)} /><Field label="رقم الهاتف" value={groupOccupants[roomId]?.[index]?.phone || ""} onChange={e => updateGroupOccupant(roomId, index, "phone", e.target.value)} /></div>)}</section>; })}
                <div style={{ marginTop: 14 }}><Btn>تأكيد حجز الغرف للمجموعة ({selectedGroupRoomIds.length})</Btn></div>
              </form>
            </section>}
            <section style={{ ...styles.card, marginTop: 16 }}><h3>حجوزات المجموعة</h3>
              {linked.length === 0 && <p style={styles.muted}>لم يتم ربط حجوزات بالمجموعة بعد.</p>}
              {linked.map(link => { const r = reservations.find(x => x.id === link.reservation_id); const b = balances.find(x => x.reservation_id === link.reservation_id); const room = rooms.find(x => x.id === r?.room_id); const guest = guests.find(x => x.id === r?.guest_id); return <article key={link.id} style={{ padding: 12, borderBottom: "1px solid #e5e8ee" }}><b>{r?.reservation_code || "حجز"} · {guest?.full_name || "—"} · غرفة {room?.room_number || "—"}</b><p>{r?.status === "confirmed" ? "حجز مسبق - لم يتم التسكين بعد" : r?.status === "checked_in" ? "تم التسكين" : r?.status} · {r?.check_in} ← {r?.check_out} · عدد الأفراد: {r?.adults || 1}{selectedGroup.pricing_mode === "per_room" ? ` · قيمة الحجز: ${cash(b?.total_amount || 0)}` : " · المحاسبة على سعر الفرد المحدد للمجموعة"}</p>{canManageGroups && <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>{r?.status === "confirmed" && r.check_in <= today() && <Btn onClick={() => checkInGroupReservation(r)}>تم التسكين / تسجيل النزيل</Btn>}{selectedGroup.pricing_mode === "per_room" && <Btn secondary onClick={() => changeReservationRate(r)}>تعديل سعر الغرفة</Btn>}<Btn secondary onClick={() => extendReservation(r, selectedGroup.pricing_mode === "per_person")}>تجديد الإقامة</Btn><Btn secondary onClick={() => moveReservationRoom(r, selectedGroup.pricing_mode === "per_person")}>نقل غرفة</Btn><Btn secondary onClick={() => unlinkGroupReservation(link.id)}>فك الربط</Btn></div>}</article>; })}
            </section>
            {canManageGroups && <section style={{ ...styles.card, marginTop: 16 }}><h3>إضافة حجوزات للحساب الجماعي</h3><Field label="بحث بكود الحجز أو اسم النزيل أو رقم الغرفة" value={groupSearch} onChange={e => setGroupSearch(e.target.value)} />
              {availableReservations.filter(r => { const b = balances.find(x => x.reservation_id === r.id); const room = rooms.find(x => x.id === r.room_id); const guest = guests.find(x => x.id === r.guest_id); return `${r.reservation_code} ${room?.room_number || ""} ${guest?.full_name || ""}`.toLowerCase().includes(groupSearch.toLowerCase()); }).slice(0, 50).map(r => { const b = balances.find(x => x.reservation_id === r.id); const room = rooms.find(x => x.id === r.room_id); const guest = guests.find(x => x.id === r.guest_id); return <label key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: 9, borderBottom: "1px solid #eee" }}><input type="checkbox" checked={selectedGroupReservations.includes(r.id)} onChange={e => setSelectedGroupReservations(old => e.target.checked ? [...old, r.id] : old.filter(id => id !== r.id))} /><span style={{ flex: 1 }}>{r.reservation_code} · {guest?.full_name || "—"} · غرفة {room?.room_number || "—"} · {r.check_in} إلى {r.check_out} · {r.adults || 1} أفراد · {cash(b?.total_amount || 0)}</span></label>; })}
              <div style={{ marginTop: 12 }}><Btn onClick={async () => { for (const id of selectedGroupReservations) await linkReservationToGroup(id); setSelectedGroupReservations([]); }}>ربط الحجوزات المحددة ({selectedGroupReservations.length})</Btn></div>
            </section>}
            {canReceiveGroupPayment && <section style={{ ...styles.card, marginTop: 16, maxWidth: 650 }}><h3>تسجيل دفعة على حساب المجموعة</h3><form onSubmit={addGroupPayment}><Field label="المبلغ" type="number" min="0.01" step="0.01" value={groupPayment.amount} onChange={e => setGroupPayment({ ...groupPayment, amount: e.target.value })} required /><label style={{ display: "block" }}>طريقة الدفع<select style={styles.input} value={groupPayment.method} onChange={e => setGroupPayment({ ...groupPayment, method: e.target.value })}><option value="cash">نقدي</option><option value="instapay">إنستاباي</option><option value="vodafone_cash">فودافون كاش</option><option value="bank_transfer">تحويل بنكي</option></select></label><Field label="رقم مرجعي" value={groupPayment.reference} onChange={e => setGroupPayment({ ...groupPayment, reference: e.target.value })} /><Field label="ملاحظات" value={groupPayment.notes} onChange={e => setGroupPayment({ ...groupPayment, notes: e.target.value })} /><Btn>حفظ الدفعة</Btn></form></section>}
            <section style={{ ...styles.card, marginTop: 16 }}><h3>سجل مدفوعات المجموعة</h3>{groupPayments.filter(p => p.group_id === selectedGroup.id).map(p => <p key={p.id} style={{ borderBottom: "1px solid #eee", padding: 8 }}>{new Date(p.received_at).toLocaleString("ar-EG")} · {cash(p.amount)} · {({ cash: "نقدي", instapay: "إنستاباي", vodafone_cash: "فودافون كاش", bank_transfer: "تحويل بنكي" })[p.method] || p.method} · {p.reference || "بدون مرجع"}</p>)}{groupPayments.every(p => p.group_id !== selectedGroup.id) && <p style={styles.muted}>لا توجد مدفوعات مسجلة.</p>}</section>
          </>;
        })()}

        {tab === "money" && finance && (
          <>
            <h2>الحسابات</h2>
            <div style={styles.grid}>
              <article style={styles.card}><small>إجمالي قيمة الحجوزات</small><h2>{cash(balances.reduce((s, b) => s + Number(b.total_amount || 0), 0))}</h2></article>
              <article style={styles.card}><small>إجمالي التحصيل</small><h2>{cash(balances.reduce((s, b) => s + Number(b.paid_amount || 0), 0))}</h2></article>
              <article style={styles.card}><small>إجمالي المتبقي</small><h2>{cash(balances.reduce((s, b) => s + Number(b.balance || 0), 0))}</h2></article>
            </div>
            <p style={styles.muted}>هذه الأرقام محسوبة من أرصدة الحجوزات المسجلة. تسجيل المصروفات وتقارير الفترات سيضاف في مرحلة مستقلة.</p>
          </>
        )}
      </main>

      <footer style={{ textAlign: "center", padding: 20, color: "#778196" }}>
        فندق أجياد · الوصول ٢ ظهرًا · المغادرة ١٢ ظهرًا
      </footer>
    </div>
  );
}
