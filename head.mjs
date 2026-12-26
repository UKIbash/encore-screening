export const instruction='Summarize the booking request. Complete the sentence with one word: one, two or cancel.'
export const prepare=q=>q+'\nThe answer is'
const dot=(a,b)=>a.reduce((v,n,i)=>v+n*b[i],0)/a.length
// Multiclass ridge regression on sampled logits with an unpenalized intercept.
export function fit(data){
 const mean=data[0].x.map((_,i)=>data.reduce((s,r)=>s+r.x[i],0)/data.length)
 const X=data.map(r=>r.x.map((n,i)=>n-mean[i]))
 const N=X.length
 const matrix=X.map((x,i)=>[...X.map((y,j)=>dot(x,y)+(i===j?0.1:0)),...[...'ABC'].map(c=>+(data[i].label===c)-1/3)])
 for(let i=0;i<N;i++){
  const row=matrix[i],d=row[i]
  for(let j=i;j<N+3;j++)row[j]/=d
  for(let k=0;k<N;k++)if(k!==i){
   const f=matrix[k][i]
   for(let j=i;j<N+3;j++)matrix[k][j]-=f*row[j]
  }
 }
 return [...'ABC'].map((c,k)=>{
  const w=mean.map((_,j)=>X.reduce((s,x,i)=>s+x[j]*matrix[i][N+k],0))
  return {c,w,b:1/3-dot(w,mean)}
 })
}
export const head=(vec,params)=>params.map(({c,w,b})=>[c,dot(vec,w)+b]).sort((a,b)=>b[1]-a[1])
