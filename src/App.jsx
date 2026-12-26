
import React, { useEffect, useMemo, useState } from "react";
import { db } from "./supabase";

const cash = n =>
  new Intl.NumberFormat("ar-EG").format(Number(n || 0)) + " ج.م";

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
  const [reservations, setReservations] = useState([]);
  const [tab, setTab] = useState("home");
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [selectedGuest, setSelectedGuest] = useState(null);
  const [guestSearch, setGuestSearch] = useState("");
  const [bookingSearch, setBookingSearch] = useState("");
  const [form, setForm] = useState(initialForm);
  const [newGuest, setNewGuest] = useState(true);
  const [payment, setPayment] = useState({ amount: "", method: "cash", notes: "" });
  const [paymentFor, setPaymentFor] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const finance = ["manager", "accounting"].includes(profile?.role);
  const canBook = ["manager", "reception"].includes(profile?.role);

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
      db.from("reservations").select("id,room_id,check_in,check_out,status"),
    ]);

    const problem = results.find(x => x.error);
    if (problem) setError(problem.error.message);

    if (results[0].data) setProfile(results[0].data);
    setRooms(results[1].data || []);
    setBalances(results[2].data || []);
    setGuests(results[3].data || []);
    setReservations(results[4].data || []);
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
    setMessage("");
    setError("");
  }

  function roomReservations(roomId) {
    return balances.filter(b => b.room_id === roomId);
  }

  function guestHistory(guestId) {
    return balances.filter(b => b.guest_id === guestId);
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
        ["confirmed", "checked_in"].includes(r.status) &&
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

      const { error: reservationError } = await db.from("reservations").insert({
        reservation_code: code,
        guest_id: guestId,
        room_id: selectedRoom.id,
        check_in: form.check_in,
        check_out: form.check_out,
        adults: Number(form.adults),
        nightly_rate: selectedRoom.nightly_rate,
        total_amount: total,
        status: "confirmed",
        notes: form.notes || null,
        created_by: session.user.id,
        updated_by: session.user.id,
      });

      if (reservationError) throw reservationError;

      setMessage(`تم إنشاء الحجز بنجاح. كود الحجز: ${code} — الإجمالي: ${cash(total)}`);
      await loadData();
    } catch (e) {
      setError(e.message || "حدث خطأ أثناء إنشاء الحجز.");
    }
    setLoading(false);
  }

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

  const roomStatus = room => occupiedRoomIds.has(room.id) ? "مشغولة الآن" : "متاحة الآن";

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
        {[["home", "الرئيسية"], ["rooms", "الغرف"], ["bookings", "الحجوزات"], ["guests", "النزلاء"], ...(finance ? [["money", "الحسابات"]] : [])].map(([key, label]) =>
          <Btn key={key} secondary={tab !== key} onClick={() => { setTab(key); setSelectedRoom(null); setSelectedGuest(null); }}>{label}</Btn>
        )}
        <button style={{ ...styles.button, marginRight: "auto" }} onClick={loadData}>تحديث البيانات</button>
      </nav>

      <main style={styles.main}>
        {error && <p style={{ background: "#ffe8e8", padding: 12, borderRadius: 8, color: "#a22" }}>{error}</p>}
        {message && <p style={{ background: "#e5f5e9", padding: 12, borderRadius: 8, color: "#17632b" }}>{message}</p>}
        {loading && <p style={styles.muted}>جاري تنفيذ العملية...</p>}

        {tab === "home" && (
          <>
            <h2>لوحة التحكم</h2>
            <div style={{ ...styles.grid, gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))" }}>
              {[
                ["إجمالي الغرف", rooms.length],
                ["مشغولة الآن", occupiedRoomIds.size],
                ["متاحة الآن", rooms.length - occupiedRoomIds.size],
                ["إجمالي الحجوزات", balances.length],
              ].map(([label, value]) =>
                <article style={styles.card} key={label}><small>{label}</small><h2>{value}</h2></article>
              )}
            </div>
            {[1, 2, 3, 4, 5].map(floor => (
              <section key={floor}>
                <h3>الدور {floor}</h3>
                <div style={styles.grid}>
                  {rooms.filter(r => Number(r.floor_no) === floor).map(room => (
                    <button key={room.id} onClick={() => openRoom(room)} style={{ ...styles.card, textAlign: "right", cursor: "pointer", color: "#202b40" }}>
                      <b>غرفة {room.room_number}</b>
                      <p>{room.room_type} · {room.category}</p>
                      <strong style={{ color: occupiedRoomIds.has(room.id) ? "#b04444" : "#21834a" }}>{roomStatus(room)}</strong>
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
                    <button key={room.id} onClick={() => openRoom(room)} style={{ ...styles.card, textAlign: "right", cursor: "pointer", color: "#202b40" }}>
                      <b>غرفة {room.room_number}</b>
                      <p>{room.room_type} · {room.category}</p>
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
            <div style={styles.grid}>
              <p>الدور: {selectedRoom.floor_no}</p>
              <p>النوع: {selectedRoom.room_type}</p>
              <p>الفئة: {selectedRoom.category}</p>
              <p>السعر: {cash(selectedRoom.nightly_rate)}</p>
              <p>الحالة الحالية: {roomStatus(selectedRoom)}</p>
            </div>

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

                <form onSubmit={createBooking} style={{ maxWidth: 650 }}>
                  {newGuest && <>
                    <Field label="اسم النزيل" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required />
                    <Field label="رقم الهاتف" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                    <Field label="الرقم القومي / رقم الهوية" value={form.identity_number} onChange={e => setForm({ ...form, identity_number: e.target.value })} />
                  </>}
                  <Field label="تاريخ الوصول" type="date" value={form.check_in} onChange={e => setForm({ ...form, check_in: e.target.value })} required />
                  <Field label="تاريخ المغادرة" type="date" min={form.check_in} value={form.check_out} onChange={e => setForm({ ...form, check_out: e.target.value })} required />
                  <Field label="عدد الأفراد" type="number" min="1" value={form.adults} onChange={e => setForm({ ...form, adults: e.target.value })} required />
                  <label>ملاحظات الحجز<input style={styles.input} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
                  {form.check_out > form.check_in && (
                    <p>عدد الليالي: {Math.round((new Date(form.check_out + "T12:00:00") - new Date(form.check_in + "T12:00:00")) / 86400000)} · الإجمالي: {cash(Math.round((new Date(form.check_out + "T12:00:00") - new Date(form.check_in + "T12:00:00")) / 86400000) * Number(selectedRoom.nightly_rate))}</p>
                  )}
                  <button style={styles.button} disabled={loading}>تأكيد الحجز</button>
                </form>
              </>
            )}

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
            <Field label="بحث بكود الحجز أو اسم النزيل أو رقم الغرفة" value={bookingSearch} onChange={e => setBookingSearch(e.target.value)} />
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", background: "white", borderCollapse: "collapse", minWidth: 750 }}>
                <thead><tr>{["الكود", "النزيل", "الغرفة", "الوصول", "المغادرة", "الإجمالي", "المدفوع", "المتبقي", "التحصيل"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #ddd" }}>{x}</th>)}</tr></thead>
                <tbody>
                  {filteredBalances.map(b => {
                    const guest = guests.find(g => g.id === b.guest_id);
                    const room = rooms.find(r => r.id === b.room_id);
                    return <tr key={b.reservation_id}>
                      <td>{b.reservation_code}</td><td>{guest?.full_name || "—"}</td><td>{room?.room_number || "—"}</td>
                      <td>{b.check_in}</td><td>{b.check_out}</td>
                      <td>{cash(b.total_amount)}</td><td>{cash(b.paid_amount)}</td><td>{cash(b.balance)}</td>
                      <td>{finance && Number(b.balance) > 0 ? <Btn onClick={() => { setPaymentFor(b.reservation_id); setPayment({ amount: String(b.balance), method: "cash", notes: "" }); }}>تسجيل دفعة</Btn> : "—"}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            {paymentFor && finance && (
              <form onSubmit={addPayment} style={{ ...styles.card, maxWidth: 450, marginTop: 20 }}>
                <h3>تسجيل دفعة</h3>
                <Field label="المبلغ" type="number" min="0.01" step="0.01" value={payment.amount} onChange={e => setPayment({ ...payment, amount: e.target.value })} required />
                <label>طريقة الدفع<select style={styles.input} value={payment.method} onChange={e => setPayment({ ...payment, method: e.target.value })}>
                  <option value="cash">نقدي</option>
                  <option value="instapay">إنستاباي</option>
                  <option value="vodafone_cash">فودافون كاش</option>
                  <option value="bank_transfer">تحويل بنكي</option>
                </select></label>
                <Field label="ملاحظات" value={payment.notes} onChange={e => setPayment({ ...payment, notes: e.target.value })} />
                <Btn>حفظ الدفعة</Btn>
                <span style={{ marginRight: 8 }}><Btn secondary onClick={() => setPaymentFor(null)}>إلغاء</Btn></span>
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
                <button key={g.id} style={{ ...styles.card, textAlign: "right", cursor: "pointer", color: "#202b40" }} onClick={() => setSelectedGuest(g)}>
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
