// Original contest training examples. Each group also supplies MiniLM references.
export const samples = {
  permit_not_satisfied: [
    'Enable flag false on this cycle',
    'An unsatisfied run permit blocks the output rung.',
    'Overload relay needs resetting after a trip.',
    'The interlock logic rejects operation in service mode.',
    'There is a stop circuit fault in the permissive path.',
    'Run authorization was lost during the sequence.',
    'The safety conditions prevent activation.',
    'PLC reports running prohibited.'
  ],
  start_signal_missing: [
    'Start signal missing at the PLC.',
    'The start input is mapped to the wrong address.',
    'Faulty pushbutton on the operator panel',
    'Input module offline so no buttons register',
    'A short start pulse got filtered out.',
    'Start switch wiring fault',
    'The controller cannot read its input image.',
    'Start request went to the wrong station.'
  ],
  output_or_contactor_open: [
    'Contactor coil circuit interrupted',
    'A burnt output module cannot drive the relay.',
    'The command bit is stuck low.',
    'The contactor has a defective auxiliary block.',
    'Coil voltage rating is incorrect.',
    'Starter relay keeps chattering.',
    'PLC output cable unplugged',
    'The contactor spring has failed.'
  ],
  motor_or_power_fault: [
    'Damaged motor bearings cause drag.',
    'The motor has an internal short.',
    'Power supply voltage is too low under load.',
    'Check the mains breaker for a trip.',
    'The motor is overloaded by the pump.',
    'Plant power outage',
    'Supply phases connected incorrectly',
    'Fault in the motor terminal box'
  ],
  uncertain_insufficient_evidence: [
    'Insufficient data for a conclusion.',
    'I am unsure because the measurements conflict.',
    'Cannot decide between a sensor problem and a wiring fault.',
    'I need more evidence before blaming any component.',
    'It is still unclear what failed.',
    'The test was inconclusive.',
    'I have not checked enough points to be sure.',
    'We do not know the cause yet.'
  ],
  other_unclear: [
    'Great exercise!',
    'Where can I find the manual?',
    'Save my progress please.',
    'It is a sunny day.',
    'Show the instructions again.',
    'This is my first lesson.',
    'Hello from the classroom',
    'How much time is left?'
  ]
}
