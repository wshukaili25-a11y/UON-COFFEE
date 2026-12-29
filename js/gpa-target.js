// Semester GPA needed to reach a cumulative target. Pure, so it can be tested.
const MAX=4;
// repeated: [{hours, previousPoints}] for courses in next semester that replace an earlier grade.
export function requiredGpa({currentGpa,previousHours,target,hours,repeated=[]}){
  const repeatedHours=repeated.reduce((sum,c)=>sum+c.hours,0);
  if(!(target>0&&target<=MAX&&hours>0&&previousHours>=0&&currentGpa>=0&&currentGpa<=MAX))return{status:'invalid'};
  if(repeatedHours>hours||repeatedHours>previousHours)return{status:'repeated-mismatch'};
  const keptPoints=currentGpa*previousHours-repeated.reduce((sum,c)=>sum+c.hours*c.previousPoints,0);
  const totalHours=previousHours+hours-repeatedHours;
  const needed=(target*totalHours-keptPoints)/hours;
  if(needed<=0)return{status:'reached'};
  if(needed>MAX+1e-9)return{status:'impossible',best:(keptPoints+MAX*hours)/totalHours};
  // Round up: rounding down would leave the student just short of the target.
  return{status:'ok',needed:Math.ceil(needed*100-1e-6)/100};
}
