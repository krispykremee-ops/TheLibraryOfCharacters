import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import './App.css'
const categoryFields = {
  'Sentient Beings': [
    'Age',
    'Date of Birth',
    'Species',
    'Height',
    'Weight',
    'Occupation',
    'Origin',
    'Status'
  ],

  'Lifeforms': [
    'Species',
    'Classification',
    'Lifespan',
    'Height',
    'Habitat',
    'Diet',
    'Reproduction'
  ],

  'Fauna': [
    'Age',
    'Lifespan',
    'Height',
    'Length',
    'Weight',
    'Diet',
    'Habitat',
    'Temperament'
  ],

  'Buildings': [
    'Building Type',
    'Location',
    'Owner',
    'Construction Date',
    'Materials',
    'Condition',
    'Dimensions'
  ],

  'Locations': [
    'Region',
    'Climate',
    'Terrain',
    'Population',
    'Area',
    'Government',
    'Notable Features'
  ],

  'Items & Artifacts': [
    'Item Type',
    'Material',
    'Origin',
    'Age',
    'Weight',
    'Dimensions',
    'Condition',
    'Owner'
  ],

  'Organizations': [
    'Organization Type',
    'Founded',
    'Headquarters',
    'Leader',
    'Membership',
    'Purpose',
    'Status'
  ],

  'Flora': [
    'Species',
    'Height',
    'Lifespan',
    'Habitat',
    'Growth Period',
    'Uses',
    'Toxicity'
  ]
}

const categories = [
  'Sentient Beings',
  'Lifeforms',
  'Fauna',
  'Buildings',
  'Locations',
  'Items & Artifacts',
  'Organizations',
  'Flora'
]

function App() {
const [selectedCategory, setSelectedCategory] = useState(
  () => sessionStorage.getItem('archiveCategory') || null
)

  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

   const [selectedRecord, setSelectedRecord] = useState(null)
  const [showForm, setShowForm] = useState(false)

  const [editingRecordId, setEditingRecordId] = useState(null)
  const [records, setRecords] = useState([])

    const [form, setForm] = useState({
  category: 'Sentient Beings',
  name: '',
  description: '',
  image: null,
  details: {}
})

const [recordsLoading, setRecordsLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthLoading(false)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setAuthLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])


useEffect(() => {
  if (!session?.user) return

  async function loadRecords() {
    const { data, error } = await supabase
      .from('records')
      .select('*')
      .order('record_number', { ascending: true })

    if (error) {
      console.error('Error loading records:', error.message)
      setRecordsLoading(false)
      return
    }

    const prefixes = {
      'Sentient Beings': 'BEING',
      'Lifeforms': 'LIFE',
      'Fauna': 'FAUNA',
      'Buildings': 'BUILD',
      'Locations': 'LOC',
      'Items & Artifacts': 'ITEM',
      'Organizations': 'ORG',
      'Flora': 'FLORA'
    }

    const recordsWithImages = await Promise.all(
      data.map(async record => {
        console.log('Loading image for:', record.category, record.name, record.image_path)
        let imageUrl = null

        if (record.image_path) {
          const { data: imageData, error: imageError } =
            await supabase.storage
              .from('record-images')
              .createSignedUrl(record.image_path, 3600)

          if (imageError) {
            console.error('Image loading error:', imageError.message)
          } else {
            imageUrl = imageData.signedUrl
          }
        }

        return {
          ...record,
          dbId: record.id,
          id: `${prefixes[record.category]} ${String(record.record_number).padStart(3, '0')}`,
          imageUrl
        }
      })
    )

    setRecords(recordsWithImages)
    setRecordsLoading(false)
  }

  loadRecords()
}, [session])
useEffect(() => {
  if (selectedCategory) {
    sessionStorage.setItem('archiveCategory', selectedCategory)
  } else {
    sessionStorage.removeItem('archiveCategory')
  }
}, [selectedCategory])


  function handleImage(event) {
    const file = event.target.files[0]
    if (file) {
      setForm({ ...form, image: file })
    }
  }

 

async function saveRecord(event) {
  event.preventDefault()

  const prefixes = {
    'Sentient Beings': 'BEING',
    'Lifeforms': 'LIFE',
    'Fauna': 'FAUNA',
    'Buildings': 'BUILD',
    'Locations': 'LOC',
    'Items & Artifacts': 'ITEM',
    'Organizations': 'ORG',
    'Flora': 'FLORA'
  }

  const categoryRecords = records.filter(
    record => record.category === form.category
  )

  const recordNumber = editingRecordId
    ? records.find(record => record.id === editingRecordId)?.record_number
    : Math.max(0, ...categoryRecords.map(record => record.record_number || 0)) + 1

  let imagePath = editingRecordId
    ? records.find(record => record.id === editingRecordId)?.image_path || null
    : null

  try {
    if (form.image) {
      const extension = form.image.name.split('.').pop()
      imagePath = `${session.user.id}/${crypto.randomUUID()}.${extension}`

      const { error: uploadError } = await supabase.storage
        .from('record-images')
        .upload(imagePath, form.image)

      if (uploadError) throw uploadError
    }

    const recordData = {
  category: form.category,
  name: form.name,
  description: form.description,
  details: form.details || {},
  image_path: imagePath,
  updated_at: new Date().toISOString()
}

    let savedRecord

    if (editingRecordId) {
      const existingRecord = records.find(
        record => record.id === editingRecordId
      )

      const { data, error } = await supabase
        .from('records')
        .update(recordData)
        .eq('id', existingRecord.dbId)
        .select()
        .single()

      if (error) throw error
      savedRecord = data

    } else {
      const { data, error } = await supabase
        .from('records')
        .insert({
          ...recordData,
          user_id: session.user.id,
          record_number: recordNumber
        })
        .select()
        .single()

      if (error) throw error
      savedRecord = data
    }

   let imageUrl = null

if (savedRecord.image_path) {
  const { data: imageData, error: imageError } = await supabase.storage
    .from('record-images')
    .createSignedUrl(savedRecord.image_path, 3600)

  if (imageError) {
    console.error('Image loading error:', imageError.message)
  } else {
    imageUrl = imageData.signedUrl
  }
}

const savedForApp = {
  ...savedRecord,
  dbId: savedRecord.id,
  id: `${prefixes[savedRecord.category]} ${String(savedRecord.record_number).padStart(3, '0')}`,
  imageUrl
}
    if (editingRecordId) {
      setRecords(records.map(record =>
        record.id === editingRecordId ? savedForApp : record
      ))
      setSelectedRecord(savedForApp)
      setEditingRecordId(null)
    } else {
      setRecords([...records, savedForApp])
    }

    setShowForm(false)
    setSelectedCategory(form.category)

    setForm({
      category: 'Sentient Beings',
      name: '',
      description: '',
      image: null
    })

  } catch (error) {
    console.error('Error saving record:', error)
    alert(`Could not save record: ${error.message}`)
  }
}


  if (authLoading) {
    return <div className="archive">Loading Archive...</div>
  }

  if (!session) {
    return <LoginScreen />
  }

  return (
    <div className="archive">

      <header className="header">
        <div className="brand">
          <span className="brand-icon">✦</span>
          <h1>THE CHARACTER ARCHIVE</h1>
          <p>A COLLECTION OF WORLDS, BEINGS & HISTORY</p>
        </div>

        <nav>
          <a href="#" onClick={() => {
            setSelectedCategory(null)
            setShowForm(false)
          }}>Home</a>
          <a href="#collections" onClick={() => {
            setSelectedCategory(null)
            setShowForm(false)
          }}>Collections</a>
          <a href="#connections">Connections Atlas</a>
          <a href="#settings">Settings</a>
          <button
  className="nav-signout"
  onClick={async () => {
    await supabase.auth.signOut()
  }}
>
  Sign Out
</button>
        </nav>
      </header>

      <main>
        
{selectedRecord ? (
  <section className="record-detail">

    <button
      className="add-button"
      onClick={() => setSelectedRecord(null)}
    >
      ← Back to Collection
    </button>

    <div className="detail-header">
      <div className="detail-information">
        <p className="eyebrow">{selectedRecord.id}</p>
        <h2>{selectedRecord.name}</h2>
        <p>{selectedRecord.category}</p>
      </div>

      {selectedRecord.imageUrl && (
        <img
          className="detail-image"
          src={selectedRecord.imageUrl}
          alt={selectedRecord.name}
        />
      )}
    </div>

    <section className="detail-section">
      <h2>DESCRIPTION</h2>
      <p>
        {selectedRecord.description || 'No description has been added.'}
      </p>
    </section>
<section className="detail-section">
  <h2>DETAILS & STATISTICS</h2>

  <div className="details-grid">
    {categoryFields[selectedRecord.category]?.map(field => (
      <div key={field} className="detail-stat">
        <label>{field.toUpperCase()}</label>
        <p>{selectedRecord.details?.[field] || 'Not specified'}</p>
      </div>
    ))}
  </div>
  
</section>
    <section className="detail-section">
      <h2>RELATED RECORDS</h2>
      <p>No related records have been connected yet.</p>
    </section>
<div className="detail-actions">
  <button
    className="add-button"
    onClick={() => {
      setEditingRecordId(selectedRecord.id)
      setSelectedRecord(null)
      
    setForm({
  category: selectedRecord.category,
  name: selectedRecord.name,
  description: selectedRecord.description,
  image: null,
  details: selectedRecord.details || {}
})
      setShowForm(true)
    }}
  >
    Edit Record
  </button>

  <button
    className="delete-button"
   
onClick={async () => {
  if (!window.confirm('Are you sure you want to permanently delete this record?')) {
    return
  }

  try {
    const { error } = await supabase
      .from('records')
      .delete()
      .eq('id', selectedRecord.dbId)

    if (error) throw error

    if (selectedRecord.image_path) {
      const { error: imageError } = await supabase.storage
        .from('record-images')
        .remove([selectedRecord.image_path])

      if (imageError) {
        console.error('Could not delete image:', imageError.message)
      }
    }

    setRecords(records.filter(
      record => record.dbId !== selectedRecord.dbId
    ))

    setSelectedRecord(null)

  } catch (error) {
    console.error('Delete error:', error)
    alert(`Could not delete record: ${error.message}`)
  }
}}

  >
    Delete Record
  </button>
</div>
  </section>
) : showForm ? (

          <section className="record-form-section">
            <button className="add-button" onClick={() => setShowForm(false)}>
              ← Cancel
            </button>

            <div className="welcome">
              <p className="eyebrow">NEW ARCHIVE ENTRY</p>
              <h2>Add New Record</h2>
            </div>

            <form className="record-form" onSubmit={saveRecord}>
              <label>Category</label>
              <select
                value={form.category}
                onChange={event => setForm({
                  ...form,
                  category: event.target.value
                })}
              >
                {categories.map(category => (
                  <option key={category}>{category}</option>
                ))}
              </select>

              <label>Record Name</label>
              <input
                required
                value={form.name}
                onChange={event => setForm({
                  ...form,
                  name: event.target.value
                })}
                placeholder="Enter record name..."
              />

              <label>Description</label>
              <textarea
                rows="5"
                value={form.description}
                onChange={event => setForm({
                  ...form,
                  description: event.target.value
                })}
                placeholder="Describe this entry..."
              />
<div className="category-details">
  <h3>DETAILS & STATISTICS</h3>

  <div className="details-grid">
    {categoryFields[form.category]?.map(field => (
      <label key={field}>
        {field}

        <input
          type="text"
          value={form.details?.[field] || ''}
          onChange={event =>
            setForm({
              ...form,
              details: {
                ...form.details,
                [field]: event.target.value
              }
            })
          }
          placeholder={`Enter ${field.toLowerCase()}...`}
        />
      </label>
    ))}
  </div>
</div>
              <label>Record Image</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImage}
              />

              {form.image && (
                <img
                  className="image-preview"
                  src={URL.createObjectURL(form.image)}
                  alt="Selected record preview"
                />
              )}

              <button className="add-button" type="submit">
                Save Record
              </button>
            </form>
          </section>
        ) : selectedCategory === null ? (
          <>
            <section className="welcome">
              <p className="eyebrow">WELCOME, ARCHIVIST</p>
              <h2>The Grand Archive</h2>
              <p>
                Every story has a history. Every world has a record.
                Welcome to your personal archive.
              </p>
            </section>

            <section className="collections">
              <div className="section-heading">
                <h2>THE COLLECTIONS</h2>
                <p>Explore the contents of your archive</p>
              </div>

              <div className="category-grid">
                {categories.map(category => {
                  const count = records.filter(
                    record => record.category === category
                  ).length

                  return (
                    <button
                      className="category-card"
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                    >
                      <div className="category-image">✧</div>
                      <h3>{category}</h3>
                      <span>
                        {String(count).padStart(3, '0')} RECORDS
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="add-section">
              <h2>Expand Your Archive</h2>
              <p>Preserve something new in your collection.</p>
              <button
                className="add-button"
                onClick={() => setShowForm(true)}
              >
                + Add New Record
              </button>
            </section>
          </>
        ) : (
          <section className="collections">
            <button
              className="add-button"
              onClick={() => setSelectedCategory(null)}
            >
              ← Back to Archive
            </button>

            <div className="welcome">
              <p className="eyebrow">ARCHIVE COLLECTION</p>
              <h2>{selectedCategory}</h2>
              <p>Explore the records in this collection.</p>
            </div>

            <button
              className="add-button"
              onClick={() => {
                setForm({ ...form, category: selectedCategory })
                setShowForm(true)
              }}
            >
              + Add Record
            </button>

            <div className="record-grid">
              {records
                .filter(record => record.category === selectedCategory)
                .map(record => (
                 <article
  className="record-card"
  key={record.id}
  onClick={() => setSelectedRecord(record)}
>
                    {record.imageUrl && (
                      <img src={record.imageUrl} alt={record.name}/>
                    )}
                    <span>{record.id}</span>
                    <h3>{record.name}</h3>
                    <p>{record.description}</p>
                  </article>
                ))}
            </div>
          </section>
        )}
      </main>

      <footer>✦ THE CHARACTER ARCHIVE ✦</footer>
    </div>
  )
}

function LoginScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) {
      setError(error.message)
    }

    setLoading(false)
  }

  return (
    <div className="archive">
      <section className="welcome">
        <p className="eyebrow">PRIVATE ACCESS</p>
        <h2>The Character Archive</h2>
        <p>Sign in to enter your personal archive.</p>
      </section>

      <form className="record-form" onSubmit={handleLogin}>
        <label>Email Address</label>
        <input
          type="email"
          required
          value={email}
          onChange={event => setEmail(event.target.value)}
          placeholder="Enter your email"
        />

        <label>Password</label>
        <input
          type="password"
          required
          value={password}
          onChange={event => setPassword(event.target.value)}
          placeholder="Enter your password"
        />

        {error && <p className="error-message">{error}</p>}

        <button className="add-button" type="submit" disabled={loading}>
          {loading ? 'Signing In...' : 'Enter Archive'}
        </button>
      </form>
    </div>
  )
}

export default App
