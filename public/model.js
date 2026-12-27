// Each person offers one garment. An edge points to the owner of a desired garment.
export function cycles(edges, start='You') {
  const result=[]
  function visit(path) {
    for(const next of new Set(edges[path.at(-1)] || [])){
      if(next===start && path.length>=2) result.push(path)
      else if(path.length<3 && !path.includes(next)) visit([...path,next])
    }
  }
  visit([start])
  return result
}
export const catalog=[
 ['Maya','Harbour jacket','Jackets','M',110,66,'#326086','#d9e6ed','Washed cotton denim · Slight fading at cuffs','coat'],
 ['Leo','Saffron stripe','Knits','L',114,70,'#cf642e','#fae2cf','Soft wool blend · Excellent condition','stripe'],
 ['Nia','Fern varsity','Jackets','S',100,61,'#245648','#dde6d6','Wool body, cotton sleeves · Small mark inside','varsity'],
 ['Jules','Petal pullover','Knits','M',106,63,'#a43458','#f5dce1','Cotton knit · Light pilling','flower'],
 ['Ari','Ink rugby','Tops','XL',122,74,'#252e50','#e3dff2','Heavy cotton · Like new','rugby'],
 ['Bea','Oat cardigan','Knits','S',98,59,'#b38963','#efe3cd','Brushed cotton · Freshly mended hem','cardi'],
 ['Sam','Tide tee','Tops','M',104,67,'#327a78','#d6e9e5','Cotton jersey · Excellent condition','tee'],
 ['Noor','Cherry chore coat','Jackets','L',118,72,'#a73031','#f4ded5','Cotton twill · Faded seams','coat'],
 ['You','Plum hoodie','Knits','M',112,67,'#602248','#f0dce6','Fleece · Good condition','hood'],
 ['You','Sky tee','Tops','L',116,72,'#5488bb','#d9e6ed','Cotton · Excellent condition','tee']
].map(([owner,name,category,size,chest,length,color,bg,note,style],id)=>({owner,name,category,size,chest,length,color,bg,note,style,id}))
export function matches(offer,likes){
 const edges={You:likes.map(i=>catalog[i].owner), Maya:['Leo'],Leo:['Ari'],Nia:offer===8?['You']:[],Jules:['Nia'],Ari:['Bea'],Bea:['Sam'],Sam:['Noor'],Noor:[]}
 for (const owner of offer===8?['Leo','Sam']:['Maya','Bea','Noor']) edges[owner].push('You')
 return cycles(edges)
}

