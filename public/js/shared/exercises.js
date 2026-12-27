// The exercise list for workouts. One line each: name|muscle|equipment.
const RAW = `
Push Ups|Upper Chest|Bodyweight
Archer Push Ups|Upper Chest|Bodyweight
Close Grip Push Up|Triceps|Bodyweight
Knee Push Ups|Upper Chest|Bodyweight
Pike Push Ups|Front Delt|Bodyweight
Wide Push Ups|Lower Chest|Bodyweight
Pull Ups|Lats|Bodyweight
Chin Ups|Lats|Bodyweight
Close Grip Pull Ups|Lats|Bodyweight
Assisted Pull Ups|Lats|Machine
Muscle Ups|Lats|Bodyweight
Dips|Triceps|Bodyweight
Assisted Dips|Triceps|Machine
Ring Dips|Triceps|Bodyweight
Barbell Bench Press|Upper Chest|Barbell
Incline Bench Press|Upper Chest|Barbell
Decline Bench Press|Lower Chest|Barbell
Close Grip Bench Press|Triceps|Barbell
Paused Bench Press|Upper Chest|Barbell
Wide Grip Bench Press|Upper Chest|Barbell
Smith Machine Bench Press|Upper Chest|Machine
Dumbbell Bench Press|Upper Chest|Dumbbell
Incline Dumbbell Bench Press|Upper Chest|Dumbbell
Decline Dumbbell Bench Press|Lower Chest|Dumbbell
Dumbbell Fly|Upper Chest|Dumbbell
Incline Dumbbell Fly|Upper Chest|Dumbbell
Dumbbell Floor Press|Upper Chest|Dumbbell
Chest Press|Upper Chest|Machine
Iso-Lateral Incline Chest Press|Upper Chest|Machine
Iso-Lateral Decline Chest Press|Lower Chest|Machine
Machine Chest Fly|Upper Chest|Machine
Cable Fly|Upper Chest|Cable
High to Low Cable Fly|Lower Chest|Cable
Low to High Cable Fly|Upper Chest|Cable
Cable Chest Press|Upper Chest|Cable
Military Press|Front Delt|Barbell
Dumbbell Shoulder Press|Front Delt|Dumbbell
Seated Dumbbell Shoulder Press|Front Delt|Dumbbell
Arnold Press|Front Delt|Dumbbell
Iso-Lateral Shoulder Press|Front Delt|Machine
Machine Shoulder Press|Front Delt|Machine
Barbell Front Raise|Front Delt|Barbell
Dumbbell Front Raise|Front Delt|Dumbbell
Cable Front Raise|Front Delt|Cable
Dumbbell Lateral Raise|Middle Delt|Dumbbell
Cable Lateral Raise|Middle Delt|Cable
Machine Lateral Raise|Middle Delt|Machine
Dumbbell Reverse Fly|Rear Delt|Dumbbell
Machine Reverse Fly|Rear Delt|Machine
Dumbbell Face Pull|Rear Delt|Dumbbell
Face Pull|Rear Delt|Cable
Dumbbell External Rotation|Rotator Cuff|Dumbbell
Cable External Rotation|Rotator Cuff|Cable
Lat Pulldown|Lats|Cable
Close Grip Lat Pulldown|Lats|Cable
Reverse Grip Lat Pulldown|Lats|Cable
Cable Row|Upper Back|Cable
Barbell Row|Upper Back|Barbell
Pendlay Row|Upper Back|Barbell
Reverse Grip Bent Over Row|Upper Back|Barbell
Dumbbell Row|Upper Back|Dumbbell
Chest Supported Dumbbell Row|Upper Back|Dumbbell
Iso-Lateral Row|Lats|Machine
Iso-Lateral High Row|Lats|Machine
Iso-Lateral Low Row|Lats|Machine
T-Bar Row|Upper Back|Barbell
Meadows Row|Lats|Barbell
Dumbbell Pullover|Lats|Dumbbell
Barbell Shrug|Traps|Barbell
Dumbbell Shrug|Traps|Dumbbell
Upright Row|Traps|Barbell
Barbell Curl|Biceps|Barbell
EZ Bar Curl|Biceps|Barbell
EZ Bar Preacher Curl|Biceps|Barbell
Dumbbell Curl|Biceps|Dumbbell
Hammer Curl|Biceps|Dumbbell
Seated Hammer Curl|Biceps|Dumbbell
Single Arm Hammer Curl|Biceps|Dumbbell
Dumbbell Concentration Curl|Biceps|Dumbbell
Dumbbell Spider Curl|Biceps|Dumbbell
Waiter Curl|Biceps|Dumbbell
Zottman Curl|Biceps|Dumbbell
Bayesian Curl|Biceps|Cable
Cable Bicep Curl|Biceps|Cable
Cable Hammer Curl|Biceps|Cable
Machine Bicep Curl|Biceps|Machine
Reverse Barbell Curl|Forearms|Barbell
Reverse EZ Bar Curl|Forearms|Barbell
Dumbbell Reverse Curl|Forearms|Dumbbell
Dumbbell Reverse Wrist Curl|Forearms|Dumbbell
Cable reverse curl|Forearms|Cable
Tricep Pushdown|Triceps|Cable
Tricep Rope Pushdown|Triceps|Cable
One arm Tricep push down|Triceps|Cable
Cable Tricep Kickback|Triceps|Cable
Single arm overhead tricep extend|Triceps|Cable
Tricep Extension|Triceps|Cable
EZ Bar Lying Tricep Extension|Triceps|Barbell
Lying Tricep Extension|Triceps|Dumbbell
Seated Dumbbell Tricep Extension|Triceps|Dumbbell
Tate Press|Triceps|Dumbbell
Barbell Squat|Quadriceps|Barbell
Front Squat|Quadriceps|Barbell
Hack Squat|Quadriceps|Machine
V Squat|Quadriceps|Machine
Pendulum Squat|Quadriceps|Machine
Goblet Squat|Quadriceps|Dumbbell
Dumbbell Squat|Quadriceps|Dumbbell
Dumbbell Split Squat|Quadriceps|Dumbbell
Dumbbell Lunge|Quadriceps|Dumbbell
Sled Leg Press|Quadriceps|Machine
Leg Extension|Quadriceps|Machine
Seated Leg Curl|Hamstrings|Machine
Lying Leg Curl|Hamstrings|Machine
Romanian Deadlift|Hamstrings|Barbell
Dumbbell Romanian Deadlift|Hamstrings|Dumbbell
Good Morning|Hamstrings|Barbell
Glute Ham Raise|Hamstrings|Bodyweight
Deadlift|Lower Back|Barbell
Dumbbell Deadlift|Lower Back|Dumbbell
Back Extension|Lower Back|Bodyweight
Machine Back Extension|Lower Back|Machine
Barbell Glute Bridge|Glutes|Barbell
Hip Thrust|Glutes|Barbell
Glute Kickback|Glutes|Cable
Kettlebell Swing|Glutes|Kettlebell
Hip Abduction|Abductors|Machine
Hip Adduction|Adductors|Machine
Machine Calf Raise|Calves|Machine
Machine Calf Press|Calves|Machine
Sled Press Calf Raise|Calves|Machine
Barbell Calf Raise|Calves|Barbell
Bodyweight Calf Raise|Calves|Bodyweight
Ab crunch|Abdominals|Machine
Cable Crunch|Abdominals|Cable
Ab Wheel Rollout|Abdominals|Other
Captain's Chair Knee Raise|Abdominals|Bodyweight
Captain's Chair Leg Raise|Abdominals|Bodyweight
Lying Leg Raise|Abdominals|Bodyweight
Mountain Climbers|Abdominals|Bodyweight
V Sit|Abdominals|Bodyweight
Bicycle Crunch|Obliques|Bodyweight
Dumbbell Side Bend|Obliques|Dumbbell
Kettlebell Russian Twist|Obliques|Kettlebell
Neck Curl|Neck|Other
`;
export const EXERCISES = RAW.trim().split('\n').map((line) => {
  const [name, muscle, equipment] = line.split('|');
  return { name, muscle, equipment };
});
