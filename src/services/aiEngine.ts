import type { SurveyRecord } from '../types';
import { parseNum, toBnNum } from '../data/constants';

export interface AIInsightResponse {
  answer: string;
  highlights: Array<{ label: string; value: string }>;
  chartData?: Array<{ name: string; value: number }>;
}

export const QUICK_AI_PROMPTS = [
  'পাস ও ফেলের হার কত?',
  'কোন জেলায় সবচেয়ে বেশি ফরম জমা হয়েছে?',
  'শিক্ষার্থীদের গড় GPA ও AI ব্যবহারের অবস্থা কী?',
  'সবচেয়ে কঠিন বিষয়গুলো কী কী?',
  'শিক্ষক সন্তুষ্টি ও MPO অবস্থা দেখাও',
  'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
];

export function askLocalAI(question: string, records: SurveyRecord[]): AIInsightResponse {
  const q = question.toLowerCase();
  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');

  const countBy = (arr: SurveyRecord[], key: string): Array<{ name: string; value: number }> => {
    const map = new Map<string, number>();
    for (const r of arr) {
      const v = r[key];
      if (Array.isArray(v)) v.forEach((x) => map.set(String(x), (map.get(String(x)) || 0) + 1));
      else if (v !== undefined && v !== null && String(v).trim()) {
        map.set(String(v).trim(), (map.get(String(v).trim()) || 0) + 1);
      }
    }
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };

  if (/পাস|ফেল|pass|fail/.test(q)) {
    const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
    const total = pass + fail || 1;
    return {
      answer: `মোট ${toBnNum(pass + fail)} জন শিক্ষার্থীর ফলাফলের ভিত্তিতে পাসের হার ${toBnNum(((pass / total) * 100).toFixed(1))}% (${toBnNum(pass)} জন) এবং ফেলের হার ${toBnNum(((fail / total) * 100).toFixed(1))}% (${toBnNum(fail)} জন)।`,
      highlights: [
        { label: 'পাস', value: `${toBnNum(pass)} (${((pass / total) * 100).toFixed(1)}%)` },
        { label: 'ফেল', value: `${toBnNum(fail)} (${((fail / total) * 100).toFixed(1)}%)` },
        { label: 'মোট শিক্ষার্থী', value: toBnNum(students.length) },
      ],
      chartData: [
        { name: 'পাস', value: pass },
        { name: 'ফেল', value: fail },
      ],
    };
  }

  if (/জেলা|বিভাগ|district|division/.test(q)) {
    const dist = countBy(records, 'district').slice(0, 8);
    const top = dist[0];
    return {
      answer: top
        ? `মোট ${toBnNum(records.length)}টি রেকর্ডের মধ্যে সবচেয়ে বেশি তথ্য এসেছে "${top.name}" জেলা থেকে (${toBnNum(top.value)}টি ফরম)।`
        : 'এখনো কোনো জেলা-ভিত্তিক ডাটা জমা পড়েনি।',
      highlights: dist.slice(0, 3).map((d) => ({ label: d.name, value: `${toBnNum(d.value)}টি` })),
      chartData: dist,
    };
  }

  if (/বিষয়|কঠিন|দুর্বল|subject|weak/.test(q)) {
    const subs = countBy(students, 's_q23').slice(0, 8);
    const top = subs[0];
    return {
      answer: top
        ? `শিক্ষার্থীদের কাছে সবচেয়ে কঠিন মনে হওয়া বিষয় হলো "${top.name}" (${toBnNum(top.value)} জন উল্লেখ করেছেন)। পরবর্তী অবস্থানে রয়েছে ${subs.slice(1, 3).map((s) => s.name).join(', ') || '—'}।`
        : 'বিষয়ভিত্তিক ডাটা এখনো পাওয়া যায়নি।',
      highlights: subs.slice(0, 3).map((s) => ({ label: s.name, value: `${toBnNum(s.value)} জন` })),
      chartData: subs,
    };
  }

  if (/শিক্ষক|সন্তুষ্টি|mpo|teacher/.test(q)) {
    const sat = countBy(teachers, 't_g21');
    const mpo = countBy(teachers, 't_g1');
    const mpoYes = mpo.find((x) => x.name === 'হ্যাঁ')?.value || 0;
    return {
      answer: `মোট ${toBnNum(teachers.length)} জন শিক্ষকের মধ্যে ${toBnNum(mpoYes)} জন MPO-ভুক্ত। পেশাগত সন্তুষ্টিতে শীর্ষ মতামত: "${sat[0]?.name || '—'}" (${toBnNum(sat[0]?.value || 0)} জন)।`,
      highlights: [
        { label: 'মোট শিক্ষক', value: toBnNum(teachers.length) },
        { label: 'MPO-ভুক্ত', value: toBnNum(mpoYes) },
        { label: 'শীর্ষ সন্তুষ্টি', value: sat[0]?.name || '—' },
      ],
      chartData: sat,
    };
  }

  if (/অপারেটর|মেম্বার|টিম|team|operator/.test(q)) {
    const team = countBy(records, 'collectorMember');
    return {
      answer: team.length
        ? `সর্বোচ্চ ফরম সংগ্রহ করেছেন "${team[0].name}" (${toBnNum(team[0].value)}টি)। মোট সক্রিয় অপারেটর ${toBnNum(team.length)} জন।`
        : 'এখনো কোনো অপারেটর ফরম জমা দেননি।',
      highlights: team.slice(0, 3).map((t) => ({ label: t.name, value: `${toBnNum(t.value)}টি` })),
      chartData: team,
    };
  }

  // Default comprehensive GPA + AI overview
  const gpas = students.map((r) => parseNum(r.s_q6_gpa)).filter((n) => !Number.isNaN(n) && n >= 0 && n <= 5);
  const avgGpa = gpas.length ? (gpas.reduce((s, n) => s + n, 0) / gpas.length).toFixed(2) : '0.00';
  const aiUsers = countBy(students, 's_q74');
  const aiActive = students.filter((r) => r.s_q74 && r.s_q74 !== 'কখনো না').length;
  return {
    answer: `বর্তমান ডাটাবেজে মোট ${toBnNum(records.length)}টি ফরম আছে (শিক্ষার্থী: ${toBnNum(students.length)}, শিক্ষক: ${toBnNum(teachers.length)})। শিক্ষার্থীদের গড় GPA ${toBnNum(avgGpa)} এবং AI ব্যবহারকারী ${toBnNum(aiActive)} জন (${students.length ? toBnNum(((aiActive / students.length) * 100).toFixed(1)) : '০'}%)।`,
    highlights: [
      { label: 'মোট ফরম', value: toBnNum(records.length) },
      { label: 'গড় GPA', value: toBnNum(avgGpa) },
      { label: 'AI ব্যবহারকারী', value: toBnNum(aiActive) },
    ],
    chartData: aiUsers,
  };
}
