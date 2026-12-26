const rules = [
  [/uncertain|unsure|not sure|insufficient|cannot|can't|more evidence|don't know|unclear|not enough/i, 'uncertain_insufficient_evidence'],
  [/permit|permissive|interlock|overload|stop|enable/i, 'permit_not_satisfied'],
  [/start\b|input|button/i, 'start_signal_missing'],
  [/output|contactor|coil|relay|command/i, 'output_or_contactor_open'],
  [/motor|power|supply|mains/i, 'motor_or_power_fault']
]

export function classify(text) {
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? 'other_unclear'
}
