import type { Language } from '@prisma/client';

type Dict = Record<
  | 'start'
  | 'findDoctor'
  | 'cancel'
  | 'confirm'
  | 'reschedule'
  | 'cancelled'
  | 'confirmed'
  | 'waitlistOpen'
  | 'todayEmpty'
  | 'todayHeader'
  | 'notStaff'
  | 'notFound'
  | 'reminder24h'
  | 'reminder2h'
  | 'bookingCard'
  | 'paymentReceived'
  | 'refundIssued'
  | 'newBooking',
  string
>;

const MESSAGES: Record<Language, Dict> = {
  UZ: {
    start:
      'Assalomu alaykum! ShifoBook orqali shifokor toping, qabulga yoziling va tahlil natijalarini oling.',
    findDoctor: 'Shifokor topish',
    cancel: 'Bekor qilish',
    confirm: 'Tasdiqlayman',
    reschedule: "Vaqtni ko'chirish",
    cancelled: 'Qabul bekor qilindi.',
    confirmed: 'Qabul tasdiqlandi. Rahmat!',
    waitlistOpen: "Bo'sh vaqt paydo bo'ldi. Hoziroq band qiling:",
    todayEmpty: "Bugun qabul yo'q.",
    todayHeader: 'Bugungi navbat:',
    notStaff: 'Bu buyruq faqat klinika xodimlari uchun.',
    notFound: 'Qabul topilmadi.',
    reminder24h: 'Eslatma: ertaga soat {time} da {doctor} qabuliga yozilgansiz. Klinika: {clinic}.',
    reminder2h: 'Eslatma: 2 soatdan keyin soat {time} da {doctor} qabuli. Klinika: {clinic}.',
    bookingCard:
      'Qabul tasdiqlandi!\nKod: {code}\nShifokor: {doctor}\nKlinika: {clinic}\nManzil: {address}\nVaqt: {time}',
    paymentReceived: "To'lov qabul qilindi. Chek: {code}. Qabul tasdiqlandi.",
    refundIssued:
      "To'lov to'liq qaytarildi (100%). Yangi vaqtni tanlash uchun havoladan foydalaning.",
    newBooking: 'Yangi onlayn qabul: {code}, {time}, {doctor}.',
  },
  RU: {
    start:
      'Здравствуйте! С помощью ShifoBook найдите врача, запишитесь на приём и получите результаты анализов.',
    findDoctor: 'Найти врача',
    cancel: 'Отменить',
    confirm: 'Подтверждаю',
    reschedule: 'Перенести время',
    cancelled: 'Приём отменён.',
    confirmed: 'Приём подтверждён. Спасибо!',
    waitlistOpen: 'Появилось свободное время. Запишитесь сейчас:',
    todayEmpty: 'На сегодня приёмов нет.',
    todayHeader: 'Очередь на сегодня:',
    notStaff: 'Эта команда доступна только сотрудникам клиники.',
    notFound: 'Приём не найден.',
    reminder24h: 'Напоминание: завтра в {time} у вас приём у {doctor}. Клиника: {clinic}.',
    reminder2h: 'Напоминание: через 2 часа в {time} приём у {doctor}. Клиника: {clinic}.',
    bookingCard:
      'Приём подтверждён!\nКод: {code}\nВрач: {doctor}\nКлиника: {clinic}\nАдрес: {address}\nВремя: {time}',
    paymentReceived: 'Оплата получена. Чек: {code}. Приём подтверждён.',
    refundIssued: 'Оплата возвращена полностью (100%). Выберите новое время по ссылке.',
    newBooking: 'Новая онлайн-запись: {code}, {time}, {doctor}.',
  },
  EN: {
    start: 'Welcome to ShifoBook! Find a doctor, book an appointment and receive your lab results.',
    findDoctor: 'Find a doctor',
    cancel: 'Cancel',
    confirm: 'Confirm',
    reschedule: 'Reschedule',
    cancelled: 'The appointment has been cancelled.',
    confirmed: 'Appointment confirmed. Thank you!',
    waitlistOpen: 'A slot just opened. Book it now:',
    todayEmpty: 'No appointments today.',
    todayHeader: "Today's queue:",
    notStaff: 'This command is for clinic staff only.',
    notFound: 'Appointment not found.',
    reminder24h:
      'Reminder: tomorrow at {time} you have an appointment with {doctor}. Clinic: {clinic}.',
    reminder2h:
      'Reminder: in 2 hours at {time} you have an appointment with {doctor}. Clinic: {clinic}.',
    bookingCard:
      'Appointment confirmed!\nCode: {code}\nDoctor: {doctor}\nClinic: {clinic}\nAddress: {address}\nTime: {time}',
    paymentReceived: 'Payment received. Receipt: {code}. Appointment confirmed.',
    refundIssued: 'Your payment was fully refunded (100%). Use the link to pick a new time.',
    newBooking: 'New online booking: {code}, {time}, {doctor}.',
  },
};

export function botMessages(language: Language | null | undefined): Dict {
  return MESSAGES[language ?? 'UZ'];
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
